import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { BarAssistantClient } from '../api/client';
import {
  DEMO_BARS,
  DEMO_COCKTAILS,
  DEMO_INGREDIENTS,
  DEMO_MENU,
  DEMO_RECOMMENDED_INGREDIENTS,
} from '../data/demoData';
import type {
  Bar,
  BarTotalStats,
  Cocktail,
  Ingredient,
  MenuPublic,
  RecommendedIngredient,
  UnitSystem,
  UserProfile,
} from '../types/barAssistant';

interface BarContextValue {
  mode: 'demo' | 'live';
  apiUrl: string;
  token: string | null;
  user: UserProfile | null;
  bars: Bar[];
  activeBar: Bar;
  stats: BarTotalStats;
  cocktails: Cocktail[];
  ingredients: Ingredient[];
  recommendedIngredients: RecommendedIngredient[];
  menu: MenuPublic;
  unit: UnitSystem;
  isLoading: boolean;
  error: string | null;
  setUnit: (unit: UnitSystem) => void;
  setActiveBarId: (barId: number) => void;
  toggleFavorite: (cocktailId: number) => Promise<void>;
  toggleIngredientInShelf: (ingredientId: number) => Promise<void>;
  toggleIngredientInShoppingList: (ingredientId: number) => Promise<void>;
  rateCocktail: (cocktailId: number, rating: number) => Promise<void>;
  connectLiveServer: (serverUrl: string, email: string, password: string) => Promise<void>;
  switchToDemoMode: () => void;
  refreshData: () => Promise<void>;
  scanShelfPhoto: (file: File) => Promise<{ matchedNames: string[] }>;
  createBar: (name: string, subtitle?: string) => Promise<void>;
  joinBarByCode: (inviteCode: string) => Promise<void>;
}

const BarContext = createContext<BarContextValue | null>(null);

const STORAGE_KEY = 'cocktaillab_session_v1';

interface StoredSession {
  mode: 'demo' | 'live';
  apiUrl: string;
  token: string | null;
  barId: number | null;
  unit: UnitSystem;
}

function loadSession(): StoredSession {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSession>;
      return {
        mode: parsed.mode === 'live' && parsed.token ? 'live' : 'demo',
        apiUrl: parsed.apiUrl || '/api',
        token: parsed.token || null,
        barId: parsed.barId ?? 1,
        unit: parsed.unit || 'oz',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: 'demo',
    apiUrl: import.meta.env.VITE_API_URL || '/api',
    token: null,
    barId: 1,
    unit: 'oz',
  };
}

export function BarProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => loadSession(), []);

  const [mode, setMode] = useState<'demo' | 'live'>(initial.mode);
  const [apiUrl, setApiUrl] = useState<string>(initial.apiUrl);
  const [token, setToken] = useState<string | null>(initial.token);
  const [user, setUser] = useState<UserProfile | null>(
    initial.mode === 'demo' ? { id: 1, name: 'Darrin', email: 'host@cocktaillab.local' } : null
  );
  const [bars, setBars] = useState<Bar[]>(DEMO_BARS);
  const [activeBarId, setActiveBarIdState] = useState<number>(initial.barId ?? 1);
  const [unit, setUnitState] = useState<UnitSystem>(initial.unit);

  const [cocktails, setCocktails] = useState<Cocktail[]>(DEMO_COCKTAILS);
  const [ingredients, setIngredients] = useState<Ingredient[]>(DEMO_INGREDIENTS);
  const [recommendedIngredients, setRecommendedIngredients] = useState<RecommendedIngredient[]>(
    DEMO_RECOMMENDED_INGREDIENTS
  );
  const [menu, setMenu] = useState<MenuPublic>(DEMO_MENU);
  const [liveStats, setLiveStats] = useState<BarTotalStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const client = useMemo(
    () => new BarAssistantClient({ baseUrl: apiUrl, token, barId: activeBarId }),
    [apiUrl, token, activeBarId]
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ mode, apiUrl, token, barId: activeBarId, unit })
      );
    } catch {
      // ignore
    }
  }, [mode, apiUrl, token, activeBarId, unit]);

  // Recompute demo makeability whenever shelf ingredients change
  const computedCocktails = useMemo(() => {
    if (mode === 'live') return cocktails;
    const shelfSet = new Set(ingredients.filter((i) => i.in_bar_shelf).map((i) => i.id));
    return cocktails.map((c) => {
      const updatedIngredients = c.ingredients?.map((ci) => ({
        ...ci,
        in_bar_shelf: shelfSet.has(ci.ingredient.id),
      }));
      const makeable =
        updatedIngredients && updatedIngredients.length > 0
          ? updatedIngredients.every((ci) => ci.optional || ci.in_bar_shelf)
          : c.in_bar_shelf;
      return {
        ...c,
        in_bar_shelf: makeable,
        ingredients: updatedIngredients,
      };
    });
  }, [mode, cocktails, ingredients]);

  const activeBar = useMemo(
    () => bars.find((b) => b.id === activeBarId) ?? bars[0] ?? DEMO_BARS[0],
    [bars, activeBarId]
  );

  const stats: BarTotalStats = useMemo(() => {
    if (mode === 'live' && liveStats) return liveStats;
    const shelfBottles = ingredients.filter((i) => i.in_bar_shelf).length;
    const makeableCount = computedCocktails.filter((c) => c.in_bar_shelf).length;
    const avgCost =
      computedCocktails.reduce((acc, c) => acc + (c.pour_cost ?? 3.2), 0) /
      Math.max(1, computedCocktails.length);

    return {
      total_cocktails: computedCocktails.length,
      total_ingredients: ingredients.length,
      total_favorited_cocktails: computedCocktails.filter((c) => c.is_favorited).length,
      total_shelf_cocktails: makeableCount,
      total_bar_shelf_ingredients: shelfBottles,
      total_bar_shelf_cocktails: makeableCount,
      total_collections: 4,
      total_bar_members: 2,
      avg_pour_cost: Math.round(avgCost * 100) / 100,
    };
  }, [mode, liveStats, ingredients, computedCocktails]);

  const dynamicRecommendations = useMemo(() => {
    if (mode === 'live') return recommendedIngredients;
    const shelfSet = new Set(ingredients.filter((i) => i.in_bar_shelf).map((i) => i.id));
    return DEMO_RECOMMENDED_INGREDIENTS.filter((r) => !shelfSet.has(r.id));
  }, [mode, recommendedIngredients, ingredients]);

  const loadLiveBarData = async (barIdToLoad: number, activeClient: BarAssistantClient) => {
    setIsLoading(true);
    setError(null);
    try {
      activeClient.updateConfig({ barId: barIdToLoad });
      const [statsRes, cocktailsRes, ingredientsRes, recRes] = await Promise.allSettled([
        activeClient.getBarStats(barIdToLoad),
        activeClient.getCocktails({ perPage: 80 }),
        activeClient.getIngredients(150),
        activeClient.getRecommendedBarIngredients(barIdToLoad),
      ]);

      if (statsRes.status === 'fulfilled') setLiveStats(statsRes.value);
      if (cocktailsRes.status === 'fulfilled') setCocktails(cocktailsRes.value);
      if (ingredientsRes.status === 'fulfilled') setIngredients(ingredientsRes.value);
      if (recRes.status === 'fulfilled') setRecommendedIngredients(recRes.value);

      try {
        const publicMenu = await activeClient.getPublicMenu(barIdToLoad);
        setMenu(publicMenu);
      } catch {
        // Bar public menu might not be enabled yet
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bar data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (mode === 'live' && token) {
      (async () => {
        try {
          const [profile, barList] = await Promise.all([client.getProfile(), client.getBars()]);
          setUser(profile);
          if (barList.length > 0) {
            setBars(barList);
            const targetBarId = barList.some((b) => b.id === activeBarId)
              ? activeBarId
              : barList[0].id;
            setActiveBarIdState(targetBarId);
            await loadLiveBarData(targetBarId, client);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to reach Bar Assistant API');
        }
      })();
    }
  }, [mode, token]);

  const connectLiveServer = async (serverUrl: string, email: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const normalizedUrl = serverUrl.trim().replace(/\/+$/, '') || '/api';
      const tempClient = new BarAssistantClient({
        baseUrl: normalizedUrl,
        token: null,
        barId: null,
      });
      const auth = await tempClient.login(email, password);
      tempClient.updateConfig({ token: auth.token });

      const [profile, barList] = await Promise.all([
        tempClient.getProfile(),
        tempClient.getBars(),
      ]);

      setApiUrl(normalizedUrl);
      setToken(auth.token);
      setUser(profile);
      setMode('live');
      if (barList.length > 0) {
        setBars(barList);
        setActiveBarIdState(barList[0].id);
        await loadLiveBarData(barList[0].id, tempClient);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const switchToDemoMode = () => {
    setMode('demo');
    setToken(null);
    setError(null);
    setUser({ id: 1, name: 'Darrin', email: 'host@cocktaillab.local' });
    setBars(DEMO_BARS);
    setActiveBarIdState(DEMO_BARS[0].id);
    setCocktails(DEMO_COCKTAILS);
    setIngredients(DEMO_INGREDIENTS);
    setRecommendedIngredients(DEMO_RECOMMENDED_INGREDIENTS);
    setMenu(DEMO_MENU);
    setLiveStats(null);
  };

  const setActiveBarId = (barId: number) => {
    setActiveBarIdState(barId);
    if (mode === 'live' && token) {
      void loadLiveBarData(barId, client);
    }
  };

  const toggleFavorite = async (cocktailId: number) => {
    setCocktails((prev) =>
      prev.map((c) => (c.id === cocktailId ? { ...c, is_favorited: !c.is_favorited } : c))
    );
    if (mode === 'live') {
      try {
        await client.toggleFavorite(cocktailId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to toggle favorite');
      }
    }
  };

  const toggleIngredientInShelf = async (ingredientId: number) => {
    const target = ingredients.find((i) => i.id === ingredientId);
    if (!target) return;
    const nextInShelf = !target.in_bar_shelf;

    setIngredients((prev) =>
      prev.map((i) => (i.id === ingredientId ? { ...i, in_bar_shelf: nextInShelf } : i))
    );

    if (mode === 'live') {
      try {
        if (nextInShelf) {
          await client.batchAddToBarShelf(activeBar.id, [ingredientId]);
        } else {
          await client.batchRemoveFromBarShelf(activeBar.id, [ingredientId]);
        }
        await loadLiveBarData(activeBar.id, client);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update shelf');
      }
    }
  };

  const toggleIngredientInShoppingList = async (ingredientId: number) => {
    const target = ingredients.find((i) => i.id === ingredientId);
    if (!target) return;
    const nextInList = !target.in_shopping_list;

    setIngredients((prev) =>
      prev.map((i) => (i.id === ingredientId ? { ...i, in_shopping_list: nextInList } : i))
    );

    if (mode === 'live' && user) {
      try {
        if (nextInList) {
          await client.batchAddShoppingList(user.id, [ingredientId]);
        } else {
          await client.batchRemoveShoppingList(user.id, [ingredientId]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update shopping list');
      }
    }
  };

  const rateCocktail = async (cocktailId: number, rating: number) => {
    setCocktails((prev) =>
      prev.map((c) =>
        c.id === cocktailId
          ? {
              ...c,
              rating: {
                user: rating,
                average: c.rating?.average ?? rating,
                total_votes: (c.rating?.total_votes ?? 0) + (c.rating?.user ? 0 : 1),
              },
            }
          : c
      )
    );
    if (mode === 'live') {
      await client.rateCocktail(cocktailId, rating);
    }
  };

  const scanShelfPhoto = async (file: File): Promise<{ matchedNames: string[] }> => {
    if (mode === 'live') {
      const res = await client.scanShelfFromPhoto(file);
      const ids = res.matched.map((m) => m.id);
      if (ids.length > 0) {
        await client.batchAddToBarShelf(activeBar.id, ids);
        await loadLiveBarData(activeBar.id, client);
      }
      return { matchedNames: res.matched.map((m) => m.name) };
    }

    // Demo simulation: detect Green Chartreuse & Absinthe Verte and add to shelf
    await new Promise((r) => setTimeout(r, 900));
    const demoMatches = [14, 25];
    setIngredients((prev) =>
      prev.map((i) => (demoMatches.includes(i.id) ? { ...i, in_bar_shelf: true } : i))
    );
    return { matchedNames: ['Green Chartreuse', 'Absinthe Verte'] };
  };

  const refreshData = async () => {
    if (mode === 'live' && token) {
      await loadLiveBarData(activeBar.id, client);
    }
  };

  const createBar = async (name: string, subtitle?: string) => {
    if (mode === 'live') {
      const created = await client.createBar({ name, subtitle });
      setBars((prev) => [...prev, created]);
      setActiveBarIdState(created.id);
      await loadLiveBarData(created.id, client);
      return;
    }
    const newBar: Bar = {
      id: Date.now(),
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name,
      subtitle: subtitle || 'Private Speakeasy',
      description: null,
      invite_code: `LAB-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'active',
      is_public: true,
      settings: { default_units: unit, default_currency: 'USD', standard_drink_region: 'us' },
    };
    setBars((prev) => [...prev, newBar]);
    setActiveBarIdState(newBar.id);
  };

  const joinBarByCode = async (inviteCode: string) => {
    if (mode === 'live') {
      const joined = await client.joinBar(inviteCode);
      setBars((prev) => (prev.some((b) => b.id === joined.id) ? prev : [...prev, joined]));
      setActiveBarIdState(joined.id);
      await loadLiveBarData(joined.id, client);
      return;
    }
    const demoJoined: Bar = {
      id: Date.now(),
      slug: `bar-${inviteCode.toLowerCase()}`,
      name: `Invited Lounge (${inviteCode.toUpperCase()})`,
      subtitle: 'Shared Member Bar',
      description: 'Joined via invite code in preview mode.',
      invite_code: inviteCode.toUpperCase(),
      status: 'active',
      is_public: true,
    };
    setBars((prev) => [...prev, demoJoined]);
    setActiveBarIdState(demoJoined.id);
  };

  return (
    <BarContext.Provider
      value={{
        mode,
        apiUrl,
        token,
        user,
        bars,
        activeBar,
        stats,
        cocktails: computedCocktails,
        ingredients,
        recommendedIngredients: dynamicRecommendations,
        menu,
        unit,
        isLoading,
        error,
        setUnit: setUnitState,
        setActiveBarId,
        toggleFavorite,
        toggleIngredientInShelf,
        toggleIngredientInShoppingList,
        rateCocktail,
        connectLiveServer,
        switchToDemoMode,
        refreshData,
        scanShelfPhoto,
        createBar,
        joinBarByCode,
      }}
    >
      {children}
    </BarContext.Provider>
  );
}

export function useBar() {
  const ctx = useContext(BarContext);
  if (!ctx) throw new Error('useBar must be used inside BarProvider');
  return ctx;
}
