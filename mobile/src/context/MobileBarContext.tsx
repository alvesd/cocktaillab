import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { MobileBarAssistantClient } from '../api/client';
import {
  clearCfAccessCredentials,
  getCfAccessCredentials,
  getCfAccessHeaders,
  setCfAccessCredentials,
} from '../services/cfAccess';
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
const URL_KEY = 'cocktaillab_mobile_api_url';
const BAR_ID_KEY = 'cocktaillab_mobile_bar_id';

const DEFAULT_API_URL = 'https://bar.alves.us/api';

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
  user: UserProfile | null;
  bars: Bar[];
  activeBar: Bar;
  stats: BarTotalStats;
  cocktails: Cocktail[];
  ingredients: Ingredient[];
  recommended: RecommendedIngredient[];
  unit: UnitSystem;
  isLoading: boolean;
  error: string | null;
  cfConfigured: boolean;
  cfClientId: string;
  cfAccessHeaders: Record<string, string>;
  saveCfAccessCredentials: (clientId: string, clientSecret: string) => Promise<void>;
  clearCfAccessCredentials: () => Promise<void>;
  setUnit: (unit: UnitSystem) => void;
  setActiveBarId: (id: number) => void;
  signIn: (serverUrl: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  toggleFavorite: (cocktailId: number) => Promise<void>;
  toggleIngredientInShelf: (ingredientId: number) => Promise<void>;
  scanShelfPhoto: (uri: string) => Promise<ShelfPhotoResult>;
  addScannedBottlesToShelf: (ingredientIds: number[]) => Promise<void>;
}

const MobileBarContext = createContext<MobileBarContextValue | null>(null);

export function MobileBarProvider({ children }: { children: React.ReactNode }) {
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bars, setBars] = useState<Bar[]>([FALLBACK_BAR]);
  const [activeBarId, setActiveBarIdState] = useState<number>(1);
  const [unit, setUnit] = useState<UnitSystem>('oz');
  const [cocktails, setCocktails] = useState<Cocktail[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recommended, setRecommended] = useState<RecommendedIngredient[]>([]);
  const [stats, setStats] = useState<BarTotalStats>({
    total_cocktails: 0,
    total_ingredients: 0,
    total_bar_shelf_ingredients: 0,
    total_bar_shelf_cocktails: 0,
    total_favorited_cocktails: 0,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cfConfigured, setCfConfigured] = useState(false);
  const [cfClientId, setCfClientId] = useState('');
  const [cfAccessHeaders, setCfAccessHeaders] = useState<Record<string, string>>({});

  const refreshCfAccessState = async () => {
    const [creds, headers] = await Promise.all([
      getCfAccessCredentials(),
      getCfAccessHeaders(),
    ]);
    setCfConfigured(Boolean(creds));
    setCfClientId(creds?.clientId ?? '');
    setCfAccessHeaders(headers);
  };

  const client = useMemo(
    () => new MobileBarAssistantClient({ baseUrl: apiUrl, token, barId: activeBarId }),
    [apiUrl, token, activeBarId]
  );

  // Restore saved session & Cloudflare Access credentials from SecureStore
  useEffect(() => {
    (async () => {
      try {
        const [savedToken, savedUrl, savedBarId] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          SecureStore.getItemAsync(URL_KEY),
          SecureStore.getItemAsync(BAR_ID_KEY),
          refreshCfAccessState(),
        ]);
        if (savedUrl) setApiUrl(savedUrl);
        if (savedBarId) setActiveBarIdState(Number(savedBarId));
        if (savedToken) setToken(savedToken);
      } catch {
        // SecureStore unavailable on web fallback
      }
    })();
  }, []);

  const loadBarData = async (barId: number, activeClient: MobileBarAssistantClient) => {
    setIsLoading(true);
    setError(null);
    try {
      activeClient.updateConfig({ barId });
      const [statsRes, cocktailsRes, ingredientsRes, recRes] = await Promise.allSettled([
        activeClient.getBarStats(barId),
        activeClient.getCocktails(),
        activeClient.getIngredients(),
        activeClient.getRecommendedBarIngredients(barId),
      ]);

      if (statsRes.status === 'fulfilled') setStats(statsRes.value);
      if (cocktailsRes.status === 'fulfilled') setCocktails(cocktailsRes.value);
      if (ingredientsRes.status === 'fulfilled') setIngredients(ingredientsRes.value);
      if (recRes.status === 'fulfilled') setRecommended(recRes.value);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync bar data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const [profile, barList] = await Promise.all([client.getProfile(), client.getBars()]);
        setUser(profile);
        if (barList.length > 0) {
          setBars(barList);
          const targetId = barList.some((b) => b.id === activeBarId) ? activeBarId : barList[0].id;
          setActiveBarIdState(targetId);
          await loadBarData(targetId, client);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to reach Bar Assistant API');
      }
    })();
  }, [token]);

  const signIn = async (serverUrl: string, email: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const normalized = serverUrl.trim().replace(/\/+$/, '') || DEFAULT_API_URL;
      const tempClient = new MobileBarAssistantClient({
        baseUrl: normalized,
        token: null,
        barId: null,
      });
      const auth = await tempClient.login(email, password);
      tempClient.updateConfig({ token: auth.token });

      const [profile, barList] = await Promise.all([
        tempClient.getProfile(),
        tempClient.getBars(),
      ]);

      await Promise.all([
        SecureStore.setItemAsync(TOKEN_KEY, auth.token),
        SecureStore.setItemAsync(URL_KEY, normalized),
      ]).catch(() => undefined);

      setApiUrl(normalized);
      setToken(auth.token);
      setUser(profile);
      if (barList.length > 0) {
        setBars(barList);
        setActiveBarIdState(barList[0].id);
        await SecureStore.setItemAsync(BAR_ID_KEY, String(barList[0].id)).catch(() => undefined);
        await loadBarData(barList[0].id, tempClient);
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
    setToken(null);
    setUser(null);
    setCocktails([]);
    setIngredients([]);
    setRecommended([]);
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
      await loadBarData(activeBarId, client);
    }
  };

  const toggleFavorite = async (cocktailId: number) => {
    setCocktails((prev) =>
      prev.map((c) => (c.id === cocktailId ? { ...c, is_favorited: !c.is_favorited } : c))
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

  const scanShelfPhoto = async (uri: string): Promise<ShelfPhotoResult> => {
    if (!token) {
      throw new Error('Sign in under the Account tab to scan your shelf with Gemini AI.');
    }
    const previousShelfIds = new Set(
      ingredients.filter((i) => i.in_bar_shelf).map((i) => i.id)
    );
    const res = await client.scanShelfFromPhotoUri(uri);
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
      await client.batchRemoveFromBarShelf(activeBarId, newlyDetectedIds).catch(() => undefined);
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

  const addScannedBottlesToShelf = async (ingredientIds: number[]) => {
    if (!token || ingredientIds.length === 0) return;
    await client.batchAddToBarShelf(activeBarId, ingredientIds);
    await loadBarData(activeBarId, client);
  };

  const activeBar = useMemo(
    () => bars.find((b) => b.id === activeBarId) ?? bars[0] ?? FALLBACK_BAR,
    [bars, activeBarId]
  );

  return (
    <MobileBarContext.Provider
      value={{
        isAuthenticated: Boolean(token),
        apiUrl,
        user,
        bars,
        activeBar,
        stats,
        cocktails,
        ingredients,
        recommended,
        unit,
        isLoading,
        error,
        cfConfigured,
        cfClientId,
        cfAccessHeaders,
        saveCfAccessCredentials: saveCfAccess,
        clearCfAccessCredentials: removeCfAccess,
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
