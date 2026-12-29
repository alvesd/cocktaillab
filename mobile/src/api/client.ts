import {
  CfAccessBlockedError,
  getCfAccessHeaders,
  isCfAccessLoginUrl,
  normalizeApiUrl,
  type RemoteServerConfig,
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
import type { ShelfBottle } from './shelfScan';
import { toCatalogPage, type CatalogPage } from '../utils/catalog';

export type ConnectionTransport = 'lan' | 'remote';

export interface PhotoUploadMeta {
  fileName?: string | null;
  mimeType?: string | null;
}

export type RemoteConfigFetchResult =
  | { status: 'ok'; config: RemoteServerConfig }
  | {
      status:
        | 'no_lan_url'
        | 'not_authenticated'
        | 'not_found'
        | 'not_configured'
        | 'forbidden'
        | 'unauthorized'
        | 'http_error'
        | 'invalid_payload'
        | 'network_error';
      httpStatus?: number;
      detail: string;
    };

export interface MobileApiConfig {
  lanUrl: string;
  remoteUrl: string;
  token: string | null;
  barId: number | null;
  onTransportChange?: (transport: ConnectionTransport, baseUrl: string) => void;
}

const LAN_FAILOVER_TIMEOUT_MS = 2500;
const LAN_COOLDOWN_MS = 30000;
const REMOTE_CONFIG_TIMEOUT_MS = 3000;

let onCfAccessBlockedCallback: (() => void) | null = null;

export class HttpStatusError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'HttpStatusError';
    this.status = status;
  }
}

interface CandidateEndpoint {
  transport: ConnectionTransport;
  baseUrl: string;
  timeoutMs?: number;
}

type RequestOptions = RequestInit & {
  includeBarHeader?: boolean;
  preferActiveTransport?: boolean;
  noFailover?: boolean;
  timeoutMs?: number;
};

export class MobileBarAssistantClient {
  private config: MobileApiConfig;
  private activeTransport: ConnectionTransport;
  private activeBaseUrl: string;
  private lanFailedAt = 0;

  static onCfAccessBlocked(callback: (() => void) | null) {
    onCfAccessBlockedCallback = callback;
  }

  constructor(config: MobileApiConfig) {
    this.config = config;
    this.activeTransport = config.lanUrl ? 'lan' : 'remote';
    this.activeBaseUrl = config.lanUrl || config.remoteUrl || '';
  }

  updateConfig(partial: Partial<MobileApiConfig>) {
    this.config = { ...this.config, ...partial };
    if (partial.lanUrl !== undefined) {
      this.lanFailedAt = 0;
    }
    if (!this.activeBaseUrl) {
      this.activeTransport = this.config.lanUrl ? 'lan' : 'remote';
      this.activeBaseUrl = this.config.lanUrl || this.config.remoteUrl || '';
    }
  }

  resetLanCooldown() {
    this.lanFailedAt = 0;
  }

  getActiveTransport(): { transport: ConnectionTransport; baseUrl: string } {
    return { transport: this.activeTransport, baseUrl: this.activeBaseUrl };
  }

  private getCandidates(options: {
    preferActiveTransport?: boolean;
    timeoutMs?: number;
  }): CandidateEndpoint[] {
    const lan = this.config.lanUrl.trim().replace(/\/+$/, '');
    const remote = this.config.remoteUrl.trim().replace(/\/+$/, '');
    const lanInCooldown =
      this.lanFailedAt > 0 && Date.now() - this.lanFailedAt < LAN_COOLDOWN_MS;

    const endpoints: CandidateEndpoint[] = [];
    const lanEntry: CandidateEndpoint | null = lan
      ? {
          transport: 'lan',
          baseUrl: lan,
          timeoutMs: options.timeoutMs ?? (remote ? LAN_FAILOVER_TIMEOUT_MS : undefined),
        }
      : null;
    const remoteEntry: CandidateEndpoint | null = remote
      ? {
          transport: 'remote',
          baseUrl: remote,
          timeoutMs: options.timeoutMs,
        }
      : null;

    if (options.preferActiveTransport && this.activeTransport === 'remote' && remoteEntry) {
      endpoints.push(remoteEntry);
      if (lanEntry) endpoints.push(lanEntry);
      return endpoints;
    }

    if (lanEntry && (!lanInCooldown || !remoteEntry)) {
      endpoints.push(lanEntry);
      if (remoteEntry) endpoints.push(remoteEntry);
      return endpoints;
    }

    if (remoteEntry) endpoints.push(remoteEntry);
    if (lanEntry) endpoints.push(lanEntry);
    return endpoints;
  }

  private async executeFetch(
    endpoint: CandidateEndpoint,
    path: string,
    options: RequestInit & { includeBarHeader?: boolean }
  ) {
    const { includeBarHeader = true, headers: extraHeaders, ...rest } = options;
    const url = `${endpoint.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

    // Never send Cloudflare Access service tokens over LAN or plaintext http://
    const shouldAttachCf =
      endpoint.transport === 'remote' && endpoint.baseUrl.startsWith('https://');
    const cfHeaders = shouldAttachCf ? await getCfAccessHeaders() : {};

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

    const controller = new AbortController();
    const timer =
      endpoint.timeoutMs && endpoint.timeoutMs > 0
        ? setTimeout(() => controller.abort(), endpoint.timeoutMs)
        : null;

    let res: Response;
    try {
      res = await fetch(url, { ...rest, headers, signal: controller.signal });
    } finally {
      if (timer) clearTimeout(timer);
    }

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

    if (res.status === 204) return undefined;

    const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
    if (res.ok && contentType.includes('text/html')) {
      const html = await res.text().catch(() => '');
      if (/cloudflareaccess|cdn-cgi\/access/i.test(html)) {
        onCfAccessBlockedCallback?.();
        throw new CfAccessBlockedError();
      }
      throw new HttpStatusError(`Unexpected HTML response from server (${res.status})`);
    }

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 413 && !json?.message) {
        throw new HttpStatusError(
          'HTTP 413: Photo is too large for the server upload limit.',
          413
        );
      }
      if (res.status === 504 && !json?.message) {
        throw new HttpStatusError(
          'HTTP 504: AI shelf scan timed out on the server — try again.',
          504
        );
      }

      let validationMsg = '';
      if (json?.errors && typeof json.errors === 'object') {
        for (const val of Object.values(json.errors as Record<string, unknown>)) {
          if (Array.isArray(val) && typeof val[0] === 'string' && val[0].trim()) {
            validationMsg = val[0].trim();
            break;
          }
          if (typeof val === 'string' && val.trim()) {
            validationMsg = val.trim();
            break;
          }
        }
      }

      const rawMsg =
        validationMsg ||
        (typeof json?.message === 'string' ? json.message.trim() : '') ||
        (typeof json?.error === 'string' ? json.error.trim() : '');
      throw new HttpStatusError(
        rawMsg ? `HTTP ${res.status}: ${rawMsg}` : `API Error (${res.status})`,
        res.status
      );
    }
    return json;
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const payload = await this.requestPayload(path, options);
    return (payload?.data !== undefined ? payload.data : payload) as T;
  }

  private async requestPayload(path: string, options: RequestOptions = {}) {
    const { preferActiveTransport, noFailover, timeoutMs, ...fetchOptions } = options;
    const allCandidates = this.getCandidates({ preferActiveTransport, timeoutMs });
    const candidates = noFailover ? allCandidates.slice(0, 1) : allCandidates;
    if (candidates.length === 0) {
      throw new Error('Configure a Local LAN API URL or Remote HTTPS URL in Account.');
    }

    let lastErr: unknown = null;
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      try {
        const result = await this.executeFetch(candidate, path, fetchOptions);
        if (candidate.transport === 'lan') {
          this.lanFailedAt = 0;
        }
        const changed =
          this.activeTransport !== candidate.transport ||
          this.activeBaseUrl !== candidate.baseUrl;
        this.activeTransport = candidate.transport;
        this.activeBaseUrl = candidate.baseUrl;
        if (changed) {
          this.config.onTransportChange?.(candidate.transport, candidate.baseUrl);
        }
        return result;
      } catch (err) {
        // HTTP errors (401/422/etc.) and CF Access blocks must surface immediately without failing over.
        if (err instanceof CfAccessBlockedError || err instanceof HttpStatusError) {
          throw err;
        }
        lastErr = err;
        if (candidate.transport === 'lan') {
          this.lanFailedAt = Date.now();
        }
        if (i === candidates.length - 1) {
          throw err;
        }
      }
    }

    throw lastErr instanceof Error ? lastErr : new Error('Unable to reach Bar Assistant API');
  }

  /**
   * Fetches provisioned remote URL & optional Cloudflare Access token strictly over the LAN
   * connection so away-from-home access is configured automatically after local sign-in.
   */
  async fetchRemoteConfigFromLan(): Promise<RemoteConfigFetchResult> {
    const lan = this.config.lanUrl.trim().replace(/\/+$/, '');
    if (!lan) {
      return {
        status: 'no_lan_url',
        detail: 'Add a Local LAN API URL first to sync remote config.',
      };
    }
    if (!this.config.token) {
      return {
        status: 'not_authenticated',
        detail: 'Sign in first so the app can authenticate on your LAN.',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REMOTE_CONFIG_TIMEOUT_MS);
    try {
      const res = await fetch(`${lan}/server/remote-config`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.config.token}`,
        },
        signal: controller.signal,
      });

      if (res.status === 404) {
        return {
          status: 'not_found',
          httpStatus: 404,
          detail: `Server at ${lan} returned 404 — redeploy cocktaillab-frontend (or API) with /api/server/remote-config enabled.`,
        };
      }
      if (res.status === 204) {
        return {
          status: 'not_configured',
          httpStatus: 204,
          detail: `Reached ${lan} on LAN, but remote config is not set on the server yet.`,
        };
      }
      if (res.status === 403) {
        return {
          status: 'forbidden',
          httpStatus: 403,
          detail: `Server at ${lan} returned 403 Forbidden (check /etc/nginx/mobile-remote-config.json permissions or direct LAN access).`,
        };
      }
      if (res.status === 401) {
        return {
          status: 'unauthorized',
          httpStatus: 401,
          detail: `Server at ${lan} returned 401 Unauthorized — sign out and sign in again.`,
        };
      }
      if (!res.ok) {
        return {
          status: 'http_error',
          httpStatus: res.status,
          detail: `Server at ${lan} returned HTTP ${res.status}.`,
        };
      }

      const json = await res.json().catch(() => null);
      const data = json?.data ?? json;
      const rawRemoteUrl = typeof data?.remote_url === 'string' ? data.remote_url : '';
      const remoteUrl = normalizeApiUrl(rawRemoteUrl);
      if (!remoteUrl || !remoteUrl.startsWith('https://')) {
        return {
          status: 'invalid_payload',
          detail: 'Server returned invalid remote_url (must be https://...).',
        };
      }

      const rawClientId =
        typeof data?.cf_client_id === 'string'
          ? data.cf_client_id
          : typeof data?.cf_access_client_id === 'string'
            ? data.cf_access_client_id
            : '';
      const rawClientSecret =
        typeof data?.cf_client_secret === 'string'
          ? data.cf_client_secret
          : typeof data?.cf_access_client_secret === 'string'
            ? data.cf_access_client_secret
            : '';

      return {
        status: 'ok',
        config: {
          remoteUrl,
          cfClientId: rawClientId.trim(),
          cfClientSecret: rawClientSecret.trim(),
        },
      };
    } catch (err) {
      const errName =
        err instanceof Error ? err.name || err.message : 'NetworkError';
      return {
        status: 'network_error',
        detail: `Could not reach ${lan} on LAN (${errName}). Check home Wi-Fi and iOS Local Network permission.`,
      };
    } finally {
      clearTimeout(timer);
    }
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

  async getCocktails(page = 1): Promise<CatalogPage<Cocktail>> {
    const pageParam = page > 1 ? `&page=${page}` : '';
    return toCatalogPage(
      await this.requestPayload(
        `/cocktails?per_page=80&include=images,tags,glass,method,ingredients.ingredient${pageParam}`
      )
    );
  }

  async toggleFavorite(cocktailId: number): Promise<void> {
    await this.request(`/cocktails/${cocktailId}/toggle-favorite`, { method: 'POST' });
  }

  async getIngredients(page = 1): Promise<CatalogPage<Ingredient>> {
    const pageParam = page > 1 ? `&page=${page}` : '';
    return toCatalogPage(await this.requestPayload(`/ingredients?per_page=150${pageParam}`));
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

  async createIngredient(payload: { name: string; strength?: number }): Promise<Ingredient> {
    return this.request('/ingredients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /**
   * Uploads a photo taken with expo-camera or expo-image-picker to Bar Assistant's
   * Gemini Vision shelf scanner endpoint: POST /api/generate/shelf-from-photo
   */
  async scanShelfFromPhotoUri(
    uri: string,
    meta?: PhotoUploadMeta
  ): Promise<ShelfPhotoResult> {
    if (this.config.barId === null) {
      throw new HttpStatusError(
        'No active bar selected — choose a bar in the Account tab first.'
      );
    }

    const cleanPath = uri.split('?')[0] ?? uri;
    const rawName = (meta?.fileName || cleanPath.split('/').pop() || 'shelf-photo.jpg').trim();
    const rawMime = meta?.mimeType?.toLowerCase() ?? '';
    const ext = rawName.split('.').pop()?.toLowerCase() ?? '';

    let mimeType = 'image/jpeg';
    let targetExt = 'jpg';
    if (rawMime === 'image/png' || (!rawMime && ext === 'png')) {
      mimeType = 'image/png';
      targetExt = 'png';
    } else if (rawMime === 'image/webp' || (!rawMime && ext === 'webp')) {
      mimeType = 'image/webp';
      targetExt = 'webp';
    }

    const baseName = rawName.replace(/\.[^.]+$/, '') || 'shelf-photo';
    const filename = `${baseName}.${targetExt}`;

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
      preferActiveTransport: true,
      // A resent scan could stock a second set of matches that this response never lists.
      noFailover: true,
      timeoutMs: 180000,
    });

    // An unreadable body must not pass for "no matches": the server may have stocked some.
    if (!raw) throw new Error('The server sent an unreadable response.');

    const matched = raw?.stocked ?? raw?.matched ?? raw?.ingredients ?? [];
    const unmatched = raw?.unmatched ?? [];
    return { matched, unmatched };
  }
}
