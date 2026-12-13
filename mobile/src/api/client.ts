import {
  CfAccessBlockedError,
  getCfAccessHeaders,
  isCfAccessLoginUrl,
} from '../services/cfAccess';
import type {
  Bar,
  BarTotalStats,
  Cocktail,
  Ingredient,
  RecommendedIngredient,
  ShelfPhotoResult,
  UserProfile,
} from '../types';

export interface MobileApiConfig {
  baseUrl: string;
  token: string | null;
  barId: number | null;
}

let onCfAccessBlockedCallback: (() => void) | null = null;

export class MobileBarAssistantClient {
  private config: MobileApiConfig;

  static onCfAccessBlocked(callback: (() => void) | null) {
    onCfAccessBlockedCallback = callback;
  }

  constructor(config: MobileApiConfig) {
    this.config = config;
  }

  updateConfig(partial: Partial<MobileApiConfig>) {
    this.config = { ...this.config, ...partial };
  }

  private async request<T>(
    path: string,
    options: RequestInit & { includeBarHeader?: boolean } = {}
  ): Promise<T> {
    const { includeBarHeader = true, headers: extraHeaders, ...rest } = options;
    const base = this.config.baseUrl.replace(/\/+$/, '');
    const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;

    const cfHeaders = await getCfAccessHeaders();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...cfHeaders,
      ...(extraHeaders as Record<string, string> | undefined),
    };

    if (!(rest.body instanceof FormData) && rest.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.config.token) {
      headers.Authorization = `Bearer ${this.config.token}`;
    }
    if (includeBarHeader && this.config.barId !== null) {
      headers['Bar-Assistant-Bar-Id'] = String(this.config.barId);
    }

    const res = await fetch(url, { ...rest, headers });

    const wwwAuth = res.headers.get('www-authenticate')?.toLowerCase() ?? '';
    const location = res.headers.get('location');
    if (
      isCfAccessLoginUrl(res.url) ||
      wwwAuth.includes('cloudflare-access') ||
      (res.status === 302 && isCfAccessLoginUrl(location))
    ) {
      onCfAccessBlockedCallback?.();
      throw new CfAccessBlockedError();
    }

    if (res.status === 204) return undefined as T;

    const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
    if (res.ok && contentType.includes('text/html')) {
      const html = await res.text().catch(() => '');
      if (/cloudflareaccess|cdn-cgi\/access/i.test(html)) {
        onCfAccessBlockedCallback?.();
        throw new CfAccessBlockedError();
      }
      throw new Error(`Unexpected HTML response from server (${res.status})`);
    }

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(json?.message || json?.error || `API Error (${res.status})`);
    }
    return (json?.data !== undefined ? json.data : json) as T;
  }

  async login(email: string, password: string): Promise<{ token: string }> {
    return this.request('/auth/login', {
      method: 'POST',
      includeBarHeader: false,
      body: JSON.stringify({
        email,
        password,
        token_name: 'CocktailLab Mobile',
      }),
    });
  }

  async getProfile(): Promise<UserProfile> {
    return this.request('/profile', { includeBarHeader: false });
  }

  async getBars(): Promise<Bar[]> {
    return this.request('/bars', { includeBarHeader: false });
  }

  async getBarStats(barId: number): Promise<BarTotalStats> {
    return this.request(`/bars/${barId}/stats/totals`, { includeBarHeader: false });
  }

  async getCocktails(): Promise<Cocktail[]> {
    return this.request(
      '/cocktails?per_page=80&include=images,tags,glass,method,ingredients.ingredient'
    );
  }

  async toggleFavorite(cocktailId: number): Promise<void> {
    await this.request(`/cocktails/${cocktailId}/toggle-favorite`, { method: 'POST' });
  }

  async getIngredients(): Promise<Ingredient[]> {
    return this.request('/ingredients?per_page=150');
  }

  async batchAddToBarShelf(barId: number, ingredientIds: number[]): Promise<void> {
    await this.request(`/bars/${barId}/inventory/ingredients/batch-store`, {
      method: 'POST',
      includeBarHeader: false,
      body: JSON.stringify({ ingredients: ingredientIds }),
    });
  }

  async batchRemoveFromBarShelf(barId: number, ingredientIds: number[]): Promise<void> {
    await this.request(`/bars/${barId}/inventory/ingredients/batch-delete`, {
      method: 'POST',
      includeBarHeader: false,
      body: JSON.stringify({ ingredients: ingredientIds }),
    });
  }

  async getRecommendedBarIngredients(barId: number): Promise<RecommendedIngredient[]> {
    return this.request(`/bars/${barId}/inventory/ingredients/recommend`, {
      includeBarHeader: false,
    });
  }

  /**
   * Uploads a photo taken with expo-camera or expo-image-picker to Bar Assistant's
   * Gemini Vision shelf scanner endpoint: POST /api/generate/shelf-from-photo
   */
  async scanShelfFromPhotoUri(uri: string): Promise<ShelfPhotoResult> {
    const filename = uri.split('/').pop() || 'shelf-photo.jpg';
    const ext = filename.split('.').pop()?.toLowerCase();
    const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';

    const formData = new FormData();
    formData.append('images[]', {
      uri,
      name: filename,
      type: mimeType,
    } as unknown as Blob);
    formData.append('dry_run', '1');

    const raw = await this.request<{
      stocked?: Array<{ id: number; name: string }>;
      matched?: Array<{ id: number; name: string; confidence?: number }>;
      ingredients?: Array<{ id: number; name: string }>;
      unmatched?: string[];
    }>('/generate/shelf-from-photo', {
      method: 'POST',
      body: formData,
    });

    const matched = raw?.stocked ?? raw?.matched ?? raw?.ingredients ?? [];
    const unmatched = raw?.unmatched ?? [];
    return { matched, unmatched };
  }
}
