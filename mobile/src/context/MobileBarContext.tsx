import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {
  MobileBarAssistantClient,
  type ConnectionTransport,
  type PhotoUploadMeta,
  type RemoteConfigFetchResult,
} from '../api/client';
import {
  clearCfAccessCredentials,
  getCfAccessCredentials,
  getCfAccessHeaders,
  isLanUrl,
  isSameHttpsOrigin,
  normalizeApiUrl,
  setCfAccessCredentials,
} from '../services/cfAccess';
import { useStateWithRef } from '../hooks/useStateWithRef';
import {
  loadCatalog,
  mergeById,
  reconcileWithServer,
  type CatalogStatus,
} from '../utils/catalog';
import type {
  Bar,
  BarTotalStats,
  Cocktail,
  Ingredient,
  RecommendedIngredient,
  ShelfPhotoResult,
  UnitSystem,
  UserProfile,
} from '../types';

const TOKEN_KEY = 'cocktaillab_mobile_token';
const LEGACY_URL_KEY = 'cocktaillab_mobile_api_url';
const LAN_URL_KEY = 'cocktaillab_mobile_lan_url';
const REMOTE_URL_KEY = 'cocktaillab_mobile_remote_url';
const BAR_ID_KEY = 'cocktaillab_mobile_bar_id';

export const DEFAULT_LAN_URL = 'http://192.168.5.25:3100/api';

const FALLBACK_BAR: Bar = {
  id: 1,
  slug: 'baralvesus',
  name: 'Wigwam Spirits',
  subtitle: 'Connect to Live API in Account',
  description: null,
  is_public: true,
};

interface MobileBarContextValue {
  isAuthenticated: boolean;
  apiUrl: string;
  lanUrl: string;
  remoteUrl: string;
  activeTransport: ConnectionTransport;
  remoteSyncNotice: string | null;
  user: UserProfile | null;
  bars: Bar[];
  activeBar: Bar;
  stats: BarTotalStats;
  cocktails: Cocktail[];
  ingredients: Ingredient[];
  recommended: RecommendedIngredient[];
  unit: UnitSystem;
  isLoading: boolean;
  catalogStatus: CatalogStatus;
  error: string | null;
  cfConfigured: boolean;
  cfClientId: string;
  cfAccessHeaders: Record<string, string>;
  getImageHeaders: (uri: string) => Record<string, string> | undefined;
  saveCfAccessCredentials: (clientId: string, clientSecret: string) => Promise<void>;
  clearCfAccessCredentials: () => Promise<void>;
  updateConnectionUrls: (lanUrl: string, remoteUrl: string) => Promise<void>;
  syncRemoteConfigFromLan: () => Promise<{ synced: boolean; message: string }>;
  setUnit: (unit: UnitSystem) => void;
  setActiveBarId: (id: number) => void;
  signIn: (
    lanUrl: string,
    remoteUrl: string,
    email: string,
    password: string
  ) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  toggleFavorite: (cocktailId: number) => Promise<void>;
  toggleIngredientInShelf: (ingredientId: number) => Promise<void>;
  scanShelfPhoto: (uri: string, meta?: PhotoUploadMeta) => Promise<ShelfPhotoResult>;
  addScannedBottlesToShelf: (ingredientIds: number[], unmatchedNames?: string[]) => Promise<void>;
}

const MobileBarContext = createContext<MobileBarContextValue | null>(null);

export function MobileBarProvider({ children }: { children: React.ReactNode }) {
  const [lanUrl, setLanUrl] = useState(DEFAULT_LAN_URL);
  const [remoteUrl, setRemoteUrl] = useState('');
  const [activeTransport, setActiveTransport] = useState<ConnectionTransport>('lan');
  const [activeApiUrl, setActiveApiUrl] = useState(DEFAULT_LAN_URL);
  const [remoteSyncNotice, setRemoteSyncNotice] = useState<string | null>(null);

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bars, setBars] = useState<Bar[]>([FALLBACK_BAR]);
  const [activeBarId, setActiveBarIdState] = useState<number>(1);
  const [unit, setUnit] = useState<UnitSystem>('oz');
  const [cocktails, setCocktails, cocktailsRef] = useStateWithRef<Cocktail[]>([]);
  const [ingredients, setIngredients, ingredientsRef] = useStateWithRef<Ingredient[]>([]);
  const [recommended, setRecommended] = useState<RecommendedIngredient[]>([]);
  const [stats, setStats] = useState<BarTotalStats>({
    total_cocktails: 0,
    total_ingredients: 0,
    total_bar_shelf_ingredients: 0,
    total_bar_shelf_cocktails: 0,
    total_favorited_cocktails: 0,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>('complete');
  const [error, setError] = useState<string | null>(null);
  // Bumped whenever a new load starts or the session ends, so older loads stop updating state.
  const loadSeqRef = useRef(0);
  const loadedBarIdRef = useRef<number | null>(null);
  const ingredientsLoadRef = useRef<Promise<boolean>>(Promise.resolve(false));
  const [cfConfigured, setCfConfigured] = useState(false);
  const [cfClientId, setCfClientId] = useState('');
  const [cfAccessHeaders, setCfAccessHeaders] = useState<Record<string, string>>({});

  const handleTransportChange = useCallback(
    (transport: ConnectionTransport, baseUrl: string) => {
      setActiveTransport(transport);
      setActiveApiUrl(baseUrl);
    },
    []
  );

  const clientRef = useRef<MobileBarAssistantClient | null>(null);
  if (!clientRef.current) {
    clientRef.current = new MobileBarAssistantClient({
      lanUrl: DEFAULT_LAN_URL,
      remoteUrl: '',
      token: null,
      barId: 1,
      onTransportChange: handleTransportChange,
    });
  }
  const client = clientRef.current;

  const refreshCfAccessState = useCallback(async () => {
    const [creds, headers] = await Promise.all([
      getCfAccessCredentials(),
      getCfAccessHeaders(),
    ]);
    setCfConfigured(Boolean(creds));
    setCfClientId(creds?.clientId ?? '');
    setCfAccessHeaders(headers);
  }, []);

  const provisionRemoteConfigFromLan = useCallback(
    async (
      activeClient: MobileBarAssistantClient,
      force = false
    ): Promise<RemoteConfigFetchResult> => {
      if (!force && activeClient.getActiveTransport().transport !== 'lan') {
        return {
          status: 'network_error',
          detail: 'Remote config sync is only available over your local Wi-Fi network.',
        };
      }
      const res = await activeClient.fetchRemoteConfigFromLan();
      if (res.status !== 'ok') return res;

      const { config } = res;
      await SecureStore.setItemAsync(REMOTE_URL_KEY, config.remoteUrl).catch(
        () => undefined
      );
      setRemoteUrl(config.remoteUrl);
      activeClient.updateConfig({ remoteUrl: config.remoteUrl });

      if (config.cfClientId && config.cfClientSecret) {
        await setCfAccessCredentials(config.cfClientId, config.cfClientSecret);
        await refreshCfAccessState();
        setRemoteSyncNotice(
          `Synced remote access & Cloudflare token from LAN (${config.remoteUrl})`
        );
      } else {
        setRemoteSyncNotice(`Synced remote URL from LAN (${config.remoteUrl})`);
      }
      return res;
    },
    [refreshCfAccessState]
  );

  // Restore saved session & LAN/Remote URLs from SecureStore (migrating legacy key)
  useEffect(() => {
    (async () => {
      try {
        const [savedToken, savedLan, savedRemote, savedLegacy, savedBarId] =
          await Promise.all([
            SecureStore.getItemAsync(TOKEN_KEY),
            SecureStore.getItemAsync(LAN_URL_KEY),
            SecureStore.getItemAsync(REMOTE_URL_KEY),
            SecureStore.getItemAsync(LEGACY_URL_KEY),
            SecureStore.getItemAsync(BAR_ID_KEY),
            refreshCfAccessState(),
          ]);

        let nextLan = DEFAULT_LAN_URL;
        let nextRemote = '';

        if (savedLan !== null || savedRemote !== null) {
          nextLan = savedLan !== null ? normalizeApiUrl(savedLan) : DEFAULT_LAN_URL;
          nextRemote = savedRemote !== null ? normalizeApiUrl(savedRemote) : '';
        } else if (savedLegacy) {
          const normalizedLegacy = normalizeApiUrl(savedLegacy);
          if (isLanUrl(normalizedLegacy)) {
            nextLan = normalizedLegacy;
          } else if (normalizedLegacy) {
            nextRemote = normalizedLegacy;
          }
          await Promise.all([
            SecureStore.setItemAsync(LAN_URL_KEY, nextLan),
            SecureStore.setItemAsync(REMOTE_URL_KEY, nextRemote),
            SecureStore.deleteItemAsync(LEGACY_URL_KEY),
          ]).catch(() => undefined);
        }

        const nextBarId = savedBarId ? Number(savedBarId) : 1;
        client.updateConfig({
          lanUrl: nextLan,
          remoteUrl: nextRemote,
          token: savedToken,
          barId: nextBarId,
          onTransportChange: handleTransportChange,
        });

        setLanUrl(nextLan);
        setRemoteUrl(nextRemote);
        setActiveTransport(nextLan ? 'lan' : 'remote');
        setActiveApiUrl(nextLan || nextRemote || '');
        if (savedBarId) setActiveBarIdState(nextBarId);
        if (savedToken) setToken(savedToken);
      } catch {
        // SecureStore unavailable on web fallback
      }
    })();
  }, [client, handleTransportChange, refreshCfAccessState]);

  // Re-probe LAN when app returns to foreground (e.g. coming back onto home Wi-Fi)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        client.resetLanCooldown();
      }
    });
    return () => sub.remove();
  }, [client]);

  const loadBarData = useCallback(
    async (barId: number, activeClient: MobileBarAssistantClient) => {
      const loadId = ++loadSeqRef.current;
      const isCurrent = () => loadSeqRef.current === loadId;
      // Refreshing the bar on screen updates it in place, so the list does not shrink to one page.
      const isReload = loadedBarIdRef.current === barId;
      if (!isReload) loadedBarIdRef.current = null;
      const priorCocktailIds = new Set(cocktailsRef.current.map((c) => c.id));
      const priorIngredientIds = new Set(ingredientsRef.current.map((i) => i.id));

      setIsLoading(true);
      setCatalogStatus('loading');
      setError(null);
      try {
        activeClient.updateConfig({ barId });
        const cocktailsLoad = loadCatalog<Cocktail>({
          fetchPage: (page) => activeClient.getCocktails(page),
          isCurrent,
          onPage: (items, page) =>
            setCocktails((prev) => (page === 1 && !isReload ? items : mergeById(prev, items))),
          onComplete: (ids) =>
            setCocktails((prev) => reconcileWithServer(prev, ids, priorCocktailIds)),
        });
        const ingredientsLoad = loadCatalog<Ingredient>({
          fetchPage: (page) => activeClient.getIngredients(page),
          isCurrent,
          onPage: (items, page) =>
            setIngredients((prev) => (page === 1 && !isReload ? items : mergeById(prev, items))),
          onComplete: (ids) =>
            setIngredients((prev) => reconcileWithServer(prev, ids, priorIngredientIds)),
        });
        ingredientsLoadRef.current = ingredientsLoad.all;
        void Promise.all([cocktailsLoad.all, ingredientsLoad.all]).then((loaded) => {
          if (isCurrent()) setCatalogStatus(loaded.every(Boolean) ? 'complete' : 'incomplete');
        });

        const [statsRes, cocktailsRes, ingredientsRes, recRes] =
          await Promise.allSettled([
            activeClient.getBarStats(barId),
            cocktailsLoad.firstPage,
            ingredientsLoad.firstPage,
            activeClient.getRecommendedBarIngredients(barId),
          ]);

        if (!isCurrent()) return;
        if (statsRes.status === 'fulfilled') setStats(statsRes.value);
        if (cocktailsRes.status === 'fulfilled' && ingredientsRes.status === 'fulfilled') {
          loadedBarIdRef.current = barId;
        }
        if (recRes.status === 'fulfilled') setRecommended(recRes.value);
      } catch (err) {
        if (isCurrent()) {
          setError(err instanceof Error ? err.message : 'Unable to sync bar data');
        }
      } finally {
        if (isCurrent()) setIsLoading(false);
      }
    },
    [cocktailsRef, ingredientsRef, setCocktails, setIngredients]
  );

  useEffect(
    () => () => {
      loadSeqRef.current += 1;
    },
    []
  );

  useEffect(() => {
    if (!token) return;
    client.updateConfig({ token });
    (async () => {
      try {
        const [profile, barList] = await Promise.all([
          client.getProfile(),
          client.getBars(),
        ]);
        setUser(profile);
        await provisionRemoteConfigFromLan(client).catch(() => false);
        if (barList.length > 0) {
          setBars(barList);
          const targetId = barList.some((b) => b.id === activeBarId)
            ? activeBarId
            : barList[0].id;
          setActiveBarIdState(targetId);
          await loadBarData(targetId, client);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to reach Bar Assistant API'
        );
      }
    })();
  }, [token]);

  const signIn = async (
    nextLanInput: string,
    nextRemoteInput: string,
    email: string,
    password: string
  ) => {
    setIsLoading(true);
    setError(null);
    setRemoteSyncNotice(null);
    try {
      const nextLan = normalizeApiUrl(nextLanInput);
      const nextRemote = normalizeApiUrl(nextRemoteInput);
      if (!nextLan && !nextRemote) {
        throw new Error('Enter a Local LAN API URL or a Remote HTTPS URL.');
      }

      client.updateConfig({
        lanUrl: nextLan,
        remoteUrl: nextRemote,
        token: null,
        barId: null,
        onTransportChange: handleTransportChange,
      });
      client.resetLanCooldown();

      const auth = await client.login(email, password);
      client.updateConfig({ token: auth.token });

      const [profile, barList] = await Promise.all([
        client.getProfile(),
        client.getBars(),
      ]);

      await Promise.all([
        SecureStore.setItemAsync(TOKEN_KEY, auth.token),
        SecureStore.setItemAsync(LAN_URL_KEY, nextLan),
        SecureStore.setItemAsync(REMOTE_URL_KEY, nextRemote),
        SecureStore.deleteItemAsync(LEGACY_URL_KEY).catch(() => undefined),
      ]).catch(() => undefined);

      setLanUrl(nextLan);
      setRemoteUrl(nextRemote);
      const current = client.getActiveTransport();
      setActiveTransport(current.transport);
      setActiveApiUrl(current.baseUrl);
      setToken(auth.token);
      setUser(profile);

      await provisionRemoteConfigFromLan(client).catch(() => false);

      if (barList.length > 0) {
        setBars(barList);
        setActiveBarIdState(barList[0].id);
        await SecureStore.setItemAsync(BAR_ID_KEY, String(barList[0].id)).catch(
          () => undefined
        );
        await loadBarData(barList[0].id, client);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed';
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const signOut = async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
    loadSeqRef.current += 1;
    loadedBarIdRef.current = null;
    ingredientsLoadRef.current = Promise.resolve(false);
    client.updateConfig({ token: null });
    setIsLoading(false);
    setCatalogStatus('complete');
    setToken(null);
    setUser(null);
    setRemoteSyncNotice(null);
    setCocktails([]);
    setIngredients([]);
    setRecommended([]);
  };

  const updateConnectionUrls = async (nextLanInput: string, nextRemoteInput: string) => {
    const nextLan = normalizeApiUrl(nextLanInput);
    const nextRemote = normalizeApiUrl(nextRemoteInput);
    if (!nextLan && !nextRemote) {
      throw new Error('At least one of Local LAN URL or Remote HTTPS URL is required.');
    }

    await Promise.all([
      SecureStore.setItemAsync(LAN_URL_KEY, nextLan),
      SecureStore.setItemAsync(REMOTE_URL_KEY, nextRemote),
    ]).catch(() => undefined);

    setLanUrl(nextLan);
    setRemoteUrl(nextRemote);
    client.updateConfig({ lanUrl: nextLan, remoteUrl: nextRemote });
    client.resetLanCooldown();
  };

  const syncRemoteConfigFromLan = async (): Promise<{
    synced: boolean;
    message: string;
  }> => {
    if (!lanUrl.trim()) {
      return {
        synced: false,
        message: 'Add a Local LAN API URL first to sync remote config.',
      };
    }
    if (!token) {
      return {
        synced: false,
        message: 'Sign in first so the app can authenticate on your LAN.',
      };
    }
    client.resetLanCooldown();
    const res = await provisionRemoteConfigFromLan(client, true);
    if (res.status === 'ok') {
      return {
        synced: true,
        message: res.config.cfClientId
          ? `Synced remote access & Cloudflare token (${res.config.remoteUrl}).`
          : `Synced remote URL (${res.config.remoteUrl}).`,
      };
    }
    return {
      synced: false,
      message: res.detail,
    };
  };

  const setActiveBarId = (id: number) => {
    setActiveBarIdState(id);
    SecureStore.setItemAsync(BAR_ID_KEY, String(id)).catch(() => undefined);
    if (token) {
      void loadBarData(id, client);
    }
  };

  const refresh = async () => {
    if (token) {
      client.resetLanCooldown();
      await loadBarData(activeBarId, client);
      await provisionRemoteConfigFromLan(client).catch(() => false);
    }
  };

  const toggleFavorite = async (cocktailId: number) => {
    setCocktails((prev) =>
      prev.map((c) =>
        c.id === cocktailId ? { ...c, is_favorited: !c.is_favorited } : c
      )
    );
    if (token) {
      await client.toggleFavorite(cocktailId);
    }
  };

  const toggleIngredientInShelf = async (ingredientId: number) => {
    const target = ingredients.find((i) => i.id === ingredientId);
    if (!target) return;
    const next = !target.in_bar_shelf;

    setIngredients((prev) =>
      prev.map((i) => (i.id === ingredientId ? { ...i, in_bar_shelf: next } : i))
    );

    if (token) {
      if (next) {
        await client.batchAddToBarShelf(activeBarId, [ingredientId]);
      } else {
        await client.batchRemoveFromBarShelf(activeBarId, [ingredientId]);
      }
      await loadBarData(activeBarId, client);
    }
  };

  const waitForAllIngredients = async (): Promise<boolean> => {
    let pending: Promise<boolean>;
    let loaded: boolean;
    do {
      pending = ingredientsLoadRef.current;
      loaded = await pending;
    } while (pending !== ingredientsLoadRef.current);
    return loaded;
  };

  const scanShelfPhoto = async (
    uri: string,
    meta?: PhotoUploadMeta
  ): Promise<ShelfPhotoResult> => {
    if (!token) {
      throw new Error('Sign in under the Account tab to scan your shelf with Gemini AI.');
    }
    // Bottles missing from this list look new and get rolled back off the shelf below,
    // so a scan must never start from a partial list.
    if (!(await waitForAllIngredients())) {
      throw new Error('Your full ingredient list has not loaded. Pull to refresh, then scan again.');
    }
    const previousShelfIds = new Set(
      ingredientsRef.current.filter((i) => i.in_bar_shelf).map((i) => i.id)
    );
    const res = await client.scanShelfFromPhotoUri(uri, meta);
    const matched = res.matched.map((m) => ({
      ...m,
      alreadyInShelf: previousShelfIds.has(m.id),
    }));
    const newlyDetectedIds = matched
      .filter((m) => !m.alreadyInShelf)
      .map((m) => m.id);

    // Production barassistant/server:v6 ignores dry_run and auto-stocks matches;
    // roll back newly stocked bottles immediately until the user confirms them.
    if (newlyDetectedIds.length > 0) {
      await client
        .batchRemoveFromBarShelf(activeBarId, newlyDetectedIds)
        .catch(() => undefined);
    }

    return {
      matched,
      unmatched: res.unmatched,
    };
  };

  const saveCfAccess = async (clientId: string, clientSecret: string) => {
    await setCfAccessCredentials(clientId, clientSecret);
    await refreshCfAccessState();
  };

  const removeCfAccess = async () => {
    await clearCfAccessCredentials();
    await refreshCfAccessState();
  };

  const addScannedBottlesToShelf = async (
    ingredientIds: number[],
    unmatchedNames: string[] = []
  ) => {
    const seen = new Set<string>();
    const cleanUnmatched: string[] = [];
    for (const raw of unmatchedNames) {
      const trimmed = raw.trim();
      const key = trimmed.toLowerCase();
      if (!trimmed || seen.has(key)) continue;
      seen.add(key);
      cleanUnmatched.push(trimmed);
    }

    if (!token || (ingredientIds.length === 0 && cleanUnmatched.length === 0)) return;

    const createdIds: number[] = [];
    for (const name of cleanUnmatched) {
      const created = await client.createIngredient({ name });
      createdIds.push(created.id);
    }
    const allIds = Array.from(new Set([...ingredientIds, ...createdIds]));
    if (allIds.length > 0) {
      await client.batchAddToBarShelf(activeBarId, allIds);
    }
    await loadBarData(activeBarId, client);
  };

  const getImageHeaders = useCallback(
    (uri: string): Record<string, string> | undefined => {
      if (
        !isSameHttpsOrigin(uri, remoteUrl) ||
        Object.keys(cfAccessHeaders).length === 0
      ) {
        return undefined;
      }
      return cfAccessHeaders;
    },
    [remoteUrl, cfAccessHeaders]
  );

  const activeBar = useMemo(
    () => bars.find((b) => b.id === activeBarId) ?? bars[0] ?? FALLBACK_BAR,
    [bars, activeBarId]
  );

  const apiUrl = activeApiUrl || lanUrl || remoteUrl || DEFAULT_LAN_URL;

  return (
    <MobileBarContext.Provider
      value={{
        isAuthenticated: Boolean(token),
        apiUrl,
        lanUrl,
        remoteUrl,
        activeTransport,
        remoteSyncNotice,
        user,
        bars,
        activeBar,
        stats,
        cocktails,
        ingredients,
        recommended,
        unit,
        isLoading,
        catalogStatus,
        error,
        cfConfigured,
        cfClientId,
        cfAccessHeaders,
        getImageHeaders,
        saveCfAccessCredentials: saveCfAccess,
        clearCfAccessCredentials: removeCfAccess,
        updateConnectionUrls,
        syncRemoteConfigFromLan,
        setUnit,
        setActiveBarId,
        signIn,
        signOut,
        refresh,
        toggleFavorite,
        toggleIngredientInShelf,
        scanShelfPhoto,
        addScannedBottlesToShelf,
      }}
    >
      {children}
    </MobileBarContext.Provider>
  );
}

export function useMobileBar() {
  const ctx = useContext(MobileBarContext);
  if (!ctx) throw new Error('useMobileBar must be used inside MobileBarProvider');
  return ctx;
}
