import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { BarAssistantClient } from '../api/client';
import {
  DEMO_BARS,
  DEMO_COCKTAILS,
  DEMO_COLLECTIONS,
  DEMO_INGREDIENTS,
  DEMO_MENU,
  DEMO_RECOMMENDED_INGREDIENTS,
} from '../data/demoData';
import type {
  Bar,
  BarTotalStats,
  Cocktail,
  Collection,
  CreateCocktailInput,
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
  collections: Collection[];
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
  updateBar: (id: number, payload: { name: string; subtitle?: string; description?: string }) => Promise<void>;
  joinBarByCode: (inviteCode: string) => Promise<void>;
  createCocktail: (input: CreateCocktailInput) => Promise<Cocktail>;
  updateCocktail: (id: number, input: CreateCocktailInput) => Promise<Cocktail>;
  deleteCocktail: (id: number) => Promise<void>;
  importRecipeFromUrl: (url: string) => Promise<Cocktail>;
  importRecipeFromText: (text: string) => Promise<Cocktail>;
  createCollection: (name: string, description: string, isShared: boolean) => Promise<void>;
  toggleCocktailInCollection: (collectionId: number, cocktailId: number) => Promise<void>;
  deleteCollection: (collectionId: number) => Promise<void>;
  addCocktailToMenuCategory: (categoryName: string, cocktailId: number, price?: number) => void;
  removeCocktailFromMenuCategory: (categoryName: string, cocktailName: string) => void;
  addMenuCategory: (name: string, subtitle?: string) => void;
  addCustomBottle: (name: string, category: string, strength: number, origin?: string) => Promise<void>;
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
  const [collections, setCollections] = useState<Collection[]>(DEMO_COLLECTIONS);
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
      await client.createBar({ name, subtitle, is_public: true });
      const barList = await client.getBars();
      if (barList.length > 0) {
        setBars(barList);
        const newest =
          barList.find((b) => b.name.toLowerCase() === name.toLowerCase()) ??
          barList.reduce((max, b) => (b.id > max.id ? b : max), barList[0]);
        setActiveBarIdState(newest.id);
        await loadLiveBarData(newest.id, client);
      }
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

  const updateBar = async (
    id: number,
    payload: { name: string; subtitle?: string; description?: string }
  ) => {
    if (mode === 'live') {
      const existing = bars.find((b) => b.id === id);
      await client.updateBar(id, {
        name: payload.name,
        subtitle: payload.subtitle ?? null,
        description: payload.description ?? null,
        is_public: existing?.is_public ?? true,
      });
      const barList = await client.getBars();
      if (barList.length > 0) {
        setBars(barList);
      }
      return;
    }
    setBars((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              name: payload.name,
              subtitle: payload.subtitle ?? b.subtitle,
              description: payload.description ?? b.description,
            }
          : b
      )
    );
  };

  const joinBarByCode = async (inviteCode: string) => {
    if (mode === 'live') {
      await client.joinBar(inviteCode);
      const barList = await client.getBars();
      if (barList.length > 0) {
        setBars(barList);
        const newest = barList.reduce((max, b) => (b.id > max.id ? b : max), barList[0]);
        setActiveBarIdState(newest.id);
        await loadLiveBarData(newest.id, client);
      }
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

  const createCocktail = async (input: CreateCocktailInput): Promise<Cocktail> => {
    if (mode === 'live') {
      const created = await client.createCocktail(input);
      setCocktails((prev) => [created, ...prev]);
      return created;
    }

    const mappedIngredients = input.ingredients.map((item, idx) => {
      const ing = ingredients.find((i) => i.id === item.ingredient_id);
      return {
        sort: idx + 1,
        amount: item.amount,
        units: item.units,
        optional: Boolean(item.optional),
        note: item.note || null,
        in_bar_shelf: ing?.in_bar_shelf ?? false,
        ingredient: {
          id: item.ingredient_id,
          slug: ing?.slug ?? `ing-${item.ingredient_id}`,
          name: ing?.name ?? 'Custom Ingredient',
        },
      };
    });

    const newCocktail: Cocktail = {
      id: Date.now(),
      name: input.name,
      slug: input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: input.description || null,
      instructions: input.instructions,
      garnish: input.garnish || null,
      source: input.source || 'House Original',
      public_id: `pub-${Date.now()}`,
      abv: input.abv ?? 22,
      volume_ml: 120,
      alcohol_units: 1.5,
      calories: 170,
      in_bar_shelf: mappedIngredients.every((i) => i.optional || i.in_bar_shelf),
      is_favorited: false,
      author: input.author || user?.name || 'House Bartender',
      origin_bar: input.origin_bar || activeBar.name,
      pour_cost: 3.35,
      glass: { id: 1, name: input.glass_name || 'Coupe' },
      method: { id: 1, name: input.method_name || 'Shaken', dilution_percentage: 24 },
      images: [
        {
          id: Date.now(),
          url:
            input.image_url ||
            'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=900&q=80',
        },
      ],
      tags: (input.tags ?? ['House Original']).map((name, i) => ({ id: i + 100, name })),
      rating: { user: 5, average: 5.0, total_votes: 1 },
      ingredients: mappedIngredients,
    };

    setCocktails((prev) => [newCocktail, ...prev]);
    return newCocktail;
  };

  const updateCocktail = async (id: number, input: CreateCocktailInput): Promise<Cocktail> => {
    if (mode === 'live') {
      const updated = await client.updateCocktail(id, input);
      setCocktails((prev) => prev.map((c) => (c.id === id ? updated : c)));
      return updated;
    }

    const mappedIngredients = input.ingredients.map((item, idx) => {
      const ing = ingredients.find((i) => i.id === item.ingredient_id);
      return {
        sort: idx + 1,
        amount: item.amount,
        units: item.units,
        optional: Boolean(item.optional),
        note: item.note || null,
        in_bar_shelf: ing?.in_bar_shelf ?? false,
        ingredient: {
          id: item.ingredient_id,
          slug: ing?.slug ?? `ing-${item.ingredient_id}`,
          name: ing?.name ?? 'Custom Ingredient',
        },
      };
    });

    let updatedRecord: Cocktail | null = null;
    setCocktails((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        updatedRecord = {
          ...c,
          name: input.name,
          description: input.description || null,
          instructions: input.instructions,
          garnish: input.garnish || null,
          source: input.source || c.source,
          author: input.author || c.author,
          origin_bar: input.origin_bar || c.origin_bar,
          abv: input.abv ?? c.abv,
          glass: input.glass_name ? { id: c.glass?.id ?? 1, name: input.glass_name } : c.glass,
          method: input.method_name
            ? { id: c.method?.id ?? 1, name: input.method_name, dilution_percentage: 22 }
            : c.method,
          tags: input.tags ? input.tags.map((name, i) => ({ id: i + 200, name })) : c.tags,
          images: input.image_url ? [{ id: Date.now(), url: input.image_url }] : c.images,
          ingredients: mappedIngredients,
        };
        return updatedRecord;
      })
    );

    if (!updatedRecord) throw new Error('Cocktail not found');
    return updatedRecord;
  };

  const deleteCocktail = async (id: number): Promise<void> => {
    if (mode === 'live') {
      await client.deleteCocktail(id);
    }
    setCocktails((prev) => prev.filter((c) => c.id !== id));
    setCollections((prev) =>
      prev.map((col) => ({ ...col, cocktails: col.cocktails.filter((cid) => cid !== id) }))
    );
  };

  const importRecipeFromUrl = async (url: string): Promise<Cocktail> => {
    if (mode === 'live') {
      const scraped = await client.scrapeRecipeUrl(url);
      await client.importCocktailSchema(scraped.schema);
      await loadLiveBarData(activeBar.id, client);
      return cocktails[0];
    }

    await new Promise((r) => setTimeout(r, 650));
    const slugFromUrl = url
      .replace(/^https?:\/\//, '')
      .split('/')
      .filter(Boolean)
      .pop()
      ?.replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());

    return createCocktail({
      name: slugFromUrl && slugFromUrl.length > 3 ? slugFromUrl : 'Imported Speakeasy Sour',
      description: `Scraped and normalized from ${url} via Bar Assistant schema importer.`,
      instructions:
        '1. Combine spirits, citrus, and sweetener in a shaker tin with ice.\n2. Shake vigorously for 12 seconds until chilled.\n3. Double-strain into a chilled coupe and express citrus oil.',
      garnish: 'Expressed citrus twist',
      source: url,
      glass_name: 'Coupe',
      method_name: 'Shaken',
      abv: 21.8,
      tags: ['Imported', 'Citrus', 'Modern Classic'],
      ingredients: [
        { ingredient_id: 1, amount: 60, units: 'ml' },
        { ingredient_id: 20, amount: 22.5, units: 'ml' },
        { ingredient_id: 22, amount: 15, units: 'ml' },
      ],
    });
  };

  const importRecipeFromText = async (text: string): Promise<Cocktail> => {
    if (mode === 'live') {
      await client.generateRecipeFromText(text);
      await loadLiveBarData(activeBar.id, client);
      return cocktails[0];
    }

    await new Promise((r) => setTimeout(r, 700));
    const firstLine = text
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean);
    const title =
      firstLine && firstLine.length < 48 ? firstLine.replace(/^#+\s*/, '') : 'AI Crafted House Riff';

    return createCocktail({
      name: title,
      description: 'Parsed from freeform tasting text via Bar Assistant AI Recipe Generator.',
      instructions: text.trim(),
      garnish: 'Dehydrated citrus wheel',
      source: 'AI Recipe Parser',
      glass_name: 'Double Rocks',
      method_name: 'Stirred',
      abv: 24.5,
      tags: ['AI Generated', 'House Original'],
      ingredients: [
        { ingredient_id: 2, amount: 60, units: 'ml' },
        { ingredient_id: 12, amount: 22.5, units: 'ml' },
        { ingredient_id: 24, amount: 2, units: 'dash' },
      ],
    });
  };

  const createCollection = async (name: string, description: string, isShared: boolean) => {
    if (mode === 'live') {
      const created = await client.createCollection({
        name,
        description,
        is_bar_shared: isShared,
        cocktails: [],
      });
      setCollections((prev) => [...prev, created]);
      return;
    }
    setCollections((prev) => [
      ...prev,
      { id: Date.now(), name, description: description || null, is_bar_shared: isShared, cocktails: [] },
    ]);
  };

  const toggleCocktailInCollection = async (collectionId: number, cocktailId: number) => {
    const target = collections.find((c) => c.id === collectionId);
    if (!target) return;
    const exists = target.cocktails.includes(cocktailId);
    const nextIds = exists
      ? target.cocktails.filter((id) => id !== cocktailId)
      : [...target.cocktails, cocktailId];

    setCollections((prev) =>
      prev.map((c) => (c.id === collectionId ? { ...c, cocktails: nextIds } : c))
    );

    if (mode === 'live') {
      await client.syncCollectionCocktails(collectionId, nextIds);
    }
  };

  const deleteCollection = async (collectionId: number) => {
    if (mode === 'live') {
      await client.deleteCollection(collectionId);
    }
    setCollections((prev) => prev.filter((c) => c.id !== collectionId));
  };

  const addCocktailToMenuCategory = (categoryName: string, cocktailId: number, price = 16) => {
    const cocktail = cocktails.find((c) => c.id === cocktailId);
    if (!cocktail) return;
    setMenu((prev) => ({
      ...prev,
      updated_at: new Date().toISOString(),
      categories: prev.categories.map((cat) => {
        if (cat.name !== categoryName) return cat;
        if (cat.items.some((i) => i.slug === cocktail.slug)) return cat;
        return {
          ...cat,
          items: [
            ...cat.items,
            {
              type: 'cocktail',
              sort: cat.items.length + 1,
              name: cocktail.name,
              slug: cocktail.slug,
              public_id: cocktail.public_id,
              description:
                cocktail.ingredients?.map((i) => i.ingredient.name).join(', ') ||
                cocktail.description,
              image: cocktail.images?.[0]?.url ?? null,
              tags: cocktail.tags?.slice(0, 3).map((t) => t.name) ?? [],
              abv: cocktail.abv,
              glass: cocktail.glass?.name ?? null,
              price: { price, formatted_price: `$${price}`, currency: 'USD' },
            },
          ],
        };
      }),
    }));
  };

  const removeCocktailFromMenuCategory = (categoryName: string, cocktailName: string) => {
    setMenu((prev) => ({
      ...prev,
      updated_at: new Date().toISOString(),
      categories: prev.categories.map((cat) =>
        cat.name !== categoryName
          ? cat
          : { ...cat, items: cat.items.filter((i) => i.name !== cocktailName) }
      ),
    }));
  };

  const addMenuCategory = (name: string, subtitle?: string) => {
    setMenu((prev) => ({
      ...prev,
      updated_at: new Date().toISOString(),
      categories: [
        ...prev.categories,
        { id: Date.now(), name, subtitle, sort: prev.categories.length + 1, items: [] },
      ],
    }));
  };

  const addCustomBottle = async (
    name: string,
    category: string,
    strength: number,
    origin?: string
  ) => {
    if (mode === 'live') {
      const created = await client.createIngredient({ name, strength, origin });
      setIngredients((prev) => [created, ...prev]);
      return;
    }
    setIngredients((prev) => [
      {
        id: Date.now(),
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name,
        strength,
        origin: origin || 'Private Reserve',
        category,
        description: 'Added to your bar cellar.',
        color: '#e2b86b',
        cocktails_count: 0,
        in_bar_shelf: true,
        in_shopping_list: false,
      },
      ...prev,
    ]);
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
        collections,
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
        updateBar,
        joinBarByCode,
        createCocktail,
        updateCocktail,
        deleteCocktail,
        importRecipeFromUrl,
        importRecipeFromText,
        createCollection,
        toggleCocktailInCollection,
        deleteCollection,
        addCocktailToMenuCategory,
        removeCocktailFromMenuCategory,
        addMenuCategory,
        addCustomBottle,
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
