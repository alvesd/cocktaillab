import type {
  Bar,
  BarTotalStats,
  Cocktail,
  Collection,
  CreateCocktailInput,
  Ingredient,
  MenuPublic,
  PrivateMenu,
  RecommendedIngredient,
  ShelfPhotoResult,
  UpdateMenuPayload,
  UserProfile,
} from '../types/barAssistant';
import type { ShelfBottle } from './shelfScan';
import { toCatalogPage, type CatalogPage } from '../utils/catalog';

export interface ApiConfig {
  baseUrl: string;
  token: string | null;
  barId: number | null;
}

export class BarAssistantError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'BarAssistantError';
    this.status = status;
  }
}

type RawCollection = Omit<Collection, 'cocktails'> & {
  cocktails?: Array<number | { id: number }>;
};

function normalizeCollection(raw: RawCollection): Collection {
  const ids = Array.isArray(raw.cocktails)
    ? raw.cocktails
        .map((c) => (typeof c === 'number' ? c : c?.id))
        .filter((id): id is number => typeof id === 'number' && Number.isFinite(id))
    : [];
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description ?? null,
    is_bar_shared: Boolean(raw.is_bar_shared),
    cocktails: ids,
  };
}

export class BarAssistantClient {
  private config: ApiConfig;

  constructor(config: ApiConfig) {
    this.config = config;
  }

  updateConfig(partial: Partial<ApiConfig>) {
    this.config = { ...this.config, ...partial };
  }

  private async request<T>(
    path: string,
    options: RequestInit & { includeBarHeader?: boolean } = {}
  ): Promise<T> {
    const payload = await this.requestPayload(path, options);
    return (payload?.data !== undefined ? payload.data : payload) as T;
  }

  private async requestPayload(
    path: string,
    options: RequestInit & { includeBarHeader?: boolean } = {}
  ) {
    const { includeBarHeader = true, headers: extraHeaders, ...rest } = options;
    const base = this.config.baseUrl.replace(/\/+$/, '');
    const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;

    const headers = new Headers(extraHeaders);
    headers.set('Accept', 'application/json');
    if (!(rest.body instanceof FormData) && rest.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.config.token) {
      headers.set('Authorization', `Bearer ${this.config.token}`);
    }
    if (includeBarHeader && this.config.barId !== null) {
      headers.set('Bar-Assistant-Bar-Id', String(this.config.barId));
    }

    const response = await fetch(url, { ...rest, headers });

    if (response.status === 204) {
      return undefined;
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const firstValidationError =
        payload?.errors && typeof payload.errors === 'object'
          ? Object.values(payload.errors)
              .flat()
              .find((entry): entry is string => typeof entry === 'string' && entry.length > 0)
          : undefined;
      const msg =
        payload?.message ||
        firstValidationError ||
        payload?.error ||
        `Bar Assistant API error (${response.status})`;
      throw new BarAssistantError(msg, response.status);
    }

    return payload;
  }

  async getServerVersion(): Promise<{ version: string }> {
    return this.request('/server/version', { includeBarHeader: false });
  }

  async login(email: string, password: string): Promise<{ token: string }> {
    return this.request('/auth/login', {
      method: 'POST',
      includeBarHeader: false,
      body: JSON.stringify({
        email,
        password,
        token_name: 'CocktailLab Web UI',
      }),
    });
  }

  async logout(): Promise<void> {
    await this.request('/auth/logout', { method: 'POST', includeBarHeader: false });
  }

  async getProfile(): Promise<UserProfile> {
    return this.request('/profile', { includeBarHeader: false });
  }

  async updateProfile(payload: { name: string; email: string }): Promise<void> {
    await this.request('/profile', {
      method: 'POST',
      includeBarHeader: false,
      body: JSON.stringify(payload),
    });
  }

  async changePassword(payload: {
    current_password: string;
    new_password: string;
    new_password_confirmation: string;
  }): Promise<void> {
    await this.request('/profile/change-password', {
      method: 'POST',
      includeBarHeader: false,
      body: JSON.stringify(payload),
    });
  }

  async getBars(): Promise<Bar[]> {
    return this.request('/bars', { includeBarHeader: false });
  }

  async createBar(payload: {
    name: string;
    subtitle?: string;
    description?: string;
    is_public?: boolean;
  }): Promise<void> {
    await this.request('/bars', {
      method: 'POST',
      includeBarHeader: false,
      body: JSON.stringify(payload),
    });
  }

  async updateBar(
    id: number,
    payload: {
      name: string;
      subtitle?: string | null;
      description?: string | null;
      is_public?: boolean;
    }
  ): Promise<void> {
    await this.request(`/bars/${id}`, {
      method: 'PUT',
      includeBarHeader: false,
      body: JSON.stringify(payload),
    });
  }

  async joinBar(inviteCode: string): Promise<void> {
    await this.request('/bars/join', {
      method: 'POST',
      includeBarHeader: false,
      body: JSON.stringify({ invite_code: inviteCode }),
    });
  }

  async getBarStats(barId: number): Promise<BarTotalStats> {
    return this.request(`/bars/${barId}/stats/totals`, { includeBarHeader: false });
  }

  async getCocktails(params?: {
    page?: number;
    perPage?: number;
    barShelfOnly?: boolean;
    search?: string;
  }): Promise<CatalogPage<Cocktail>> {
    const query = new URLSearchParams();
    query.set('per_page', String(params?.perPage ?? 60));
    query.set('include', 'images,tags,glass,method,ingredients.ingredient,ratings');
    if (params?.barShelfOnly) {
      query.set('filter[bar_shelf]', 'true');
    }
    if (params?.search) {
      query.set('filter[name]', params.search);
    }
    if (params?.page && params.page > 1) {
      query.set('page', String(params.page));
    }
    return toCatalogPage(await this.requestPayload(`/cocktails?${query.toString()}`));
  }

  async getCocktail(idOrSlug: number | string): Promise<Cocktail> {
    return this.request(`/cocktails/${idOrSlug}`);
  }

  async toggleFavorite(cocktailId: number): Promise<{ id: number; is_favorited: boolean }> {
    return this.request(`/cocktails/${cocktailId}/toggle-favorite`, { method: 'POST' });
  }

  async rateCocktail(cocktailId: number, rating: number): Promise<void> {
    await this.request(`/cocktails/${cocktailId}/ratings`, {
      method: 'POST',
      body: JSON.stringify({ rating }),
    });
  }

  async getIngredients(perPage = 100, page = 1): Promise<CatalogPage<Ingredient>> {
    const pageParam = page > 1 ? `&page=${page}` : '';
    return toCatalogPage(
      await this.requestPayload(`/ingredients?per_page=${perPage}&include=images${pageParam}`)
    );
  }

  /** Every bottle on the bar shelf, straight from the server and across all pages. */
  async getBarShelf(barId: number): Promise<ShelfBottle[]> {
    const perPage = 500;
    const bottles: ShelfBottle[] = [];
    for (let page = 1; ; page++) {
      const batch = await this.request<ShelfBottle[]>(
        `/bars/${barId}/inventory/ingredients?per_page=${perPage}&page=${page}`,
        { includeBarHeader: false }
      );
      bottles.push(...batch.map(({ id, name }) => ({ id, name })));
      if (batch.length < perPage) return bottles;
    }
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

  async batchAddShoppingList(memberId: number, ingredientIds: number[]): Promise<void> {
    await this.request(`/members/${memberId}/shopping-list/batch-store`, {
      method: 'POST',
      body: JSON.stringify({ ingredients: ingredientIds }),
    });
  }

  async batchRemoveShoppingList(memberId: number, ingredientIds: number[]): Promise<void> {
    await this.request(`/members/${memberId}/shopping-list/batch-delete`, {
      method: 'POST',
      body: JSON.stringify({ ingredients: ingredientIds }),
    });
  }

  async getPublicMenu(barIdOrSlug: number | string): Promise<MenuPublic> {
    return this.request(`/public/bars/${barIdOrSlug}/menu`, { includeBarHeader: false });
  }

  async getMenu(): Promise<PrivateMenu> {
    return this.request('/menu');
  }

  async updateMenu(payload: UpdateMenuPayload): Promise<void> {
    await this.request('/menu', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async scanShelfFromPhoto(file: File): Promise<ShelfPhotoResult> {
    const formData = new FormData();
    formData.append('images[]', file);
    formData.append('dry_run', '1');
    const raw = await this.request<{
      stocked?: Array<{ id: number; name: string; slug?: string }>;
      matched?: Array<{ id: number; name: string; slug?: string; confidence?: number }>;
      ingredients?: Array<{ id: number; name: string; slug?: string }>;
      unmatched?: string[];
    }>('/generate/shelf-from-photo', {
      method: 'POST',
      body: formData,
    });

    // An unreadable body must not pass for "no matches": the server may have stocked some.
    if (!raw) throw new Error('The server sent an unreadable response.');

    const list = raw?.stocked ?? raw?.matched ?? raw?.ingredients ?? [];
    return {
      matched: list.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        confidence:
          'confidence' in item && typeof item.confidence === 'number'
            ? item.confidence
            : undefined,
      })),
      unmatched: raw?.unmatched ?? [],
    };
  }

  async createCocktail(input: CreateCocktailInput): Promise<Cocktail> {
    return this.request('/cocktails', {
      method: 'POST',
      body: JSON.stringify({
        name: input.name,
        description: input.description || null,
        instructions: input.instructions,
        garnish: input.garnish || null,
        source: input.source || null,
        author: input.author || null,
        origin_bar: input.origin_bar || null,
        tags: input.tags ?? [],
        ingredients: input.ingredients.map((item, idx) => ({
          ingredient_id: item.ingredient_id,
          amount: item.amount,
          units: item.units,
          sort: idx + 1,
          optional: Boolean(item.optional),
          note: item.note || null,
        })),
      }),
    });
  }

  async updateCocktail(id: number, input: CreateCocktailInput): Promise<Cocktail> {
    return this.request(`/cocktails/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: input.name,
        description: input.description || null,
        instructions: input.instructions,
        garnish: input.garnish || null,
        source: input.source || null,
        author: input.author || null,
        origin_bar: input.origin_bar || null,
        tags: input.tags ?? [],
        ingredients: input.ingredients.map((item, idx) => ({
          ingredient_id: item.ingredient_id,
          amount: item.amount,
          units: item.units,
          sort: idx + 1,
          optional: Boolean(item.optional),
          note: item.note || null,
        })),
      }),
    });
  }

  async deleteCocktail(id: number): Promise<void> {
    await this.request(`/cocktails/${id}`, { method: 'DELETE' });
  }

  async scrapeRecipeUrl(url: string): Promise<{ schema: Record<string, unknown> }> {
    return this.request('/import/scrape', {
      method: 'POST',
      body: JSON.stringify({ source: url }),
    });
  }

  async importCocktailSchema(schema: Record<string, unknown>): Promise<void> {
    await this.request('/import/cocktail', {
      method: 'POST',
      body: JSON.stringify({ source: schema, duplicate_actions: 'none' }),
    });
  }

  async generateRecipeFromText(text: string): Promise<Record<string, unknown>> {
    return this.request('/generate/cocktail-recipe-from-text', {
      method: 'POST',
      body: JSON.stringify({ recipe: text }),
    });
  }

  async getCollections(): Promise<Collection[]> {
    const rows = await this.request<RawCollection[]>('/collections?include=cocktails');
    return Array.isArray(rows) ? rows.map(normalizeCollection) : [];
  }

  async createCollection(payload: {
    name: string;
    description?: string;
    is_bar_shared?: boolean;
    cocktails?: number[];
  }): Promise<Collection> {
    const created = await this.request<RawCollection>('/collections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return normalizeCollection(created);
  }

  async syncCollectionCocktails(collectionId: number, cocktailIds: number[]): Promise<void> {
    await this.request(`/collections/${collectionId}/cocktails`, {
      method: 'PUT',
      body: JSON.stringify({ cocktails: cocktailIds }),
    });
  }

  async deleteCollection(collectionId: number): Promise<void> {
    await this.request(`/collections/${collectionId}`, { method: 'DELETE' });
  }

  async createIngredient(payload: {
    name: string;
    strength?: number;
    origin?: string;
    description?: string;
  }): Promise<Ingredient> {
    return this.request('/ingredients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteIngredient(id: number): Promise<void> {
    await this.request(`/ingredients/${id}`, { method: 'DELETE' });
  }
}
