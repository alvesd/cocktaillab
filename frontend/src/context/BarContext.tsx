import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BarAssistantClient } from '../api/client';
import { useStateWithRef } from '../hooks/useStateWithRef';
import {
  loadCatalog,
  mergeById,
  reconcileWithServer,
  type CatalogStatus,
} from '../utils/catalog';
import { toSameOriginImageUrl } from '../utils/imageUrl';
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
  PrivateMenu,
  RecommendedIngredient,
  ShelfPhotoResult,
  UnitSystem,
  UpdateMenuPayload,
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
  menuEnabled: boolean;
  menuSaving: boolean;
  unit: UnitSystem;
  isLoading: boolean;
  catalogStatus: CatalogStatus;
  error: string | null;
  setUnit: (unit: UnitSystem) => void;
  setActiveBarId: (barId: number) => void;
  toggleFavorite: (cocktailId: number) => Promise<void>;
  toggleIngredientInShelf: (ingredientId: number) => Promise<void>;
  toggleIngredientInShoppingList: (ingredientId: number) => Promise<void>;
  markIngredientAllOut: (ingredientId: number) => Promise<void>;
  deleteIngredient: (ingredientId: number) => Promise<void>;
  rateCocktail: (cocktailId: number, rating: number) => Promise<void>;
  connectLiveServer: (serverUrl: string, email: string, password: string) => Promise<void>;
  updateProfile: (payload: { name: string; email: string }) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  switchToDemoMode: () => void;
  refreshData: () => Promise<void>;
  scanShelfPhoto: (file: File) => Promise<ShelfPhotoResult>;
  confirmScannedBottles: (ingredientIds: number[], unmatchedNames?: string[]) => Promise<void>;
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
  toggleMenuEnabled: (enabled: boolean) => Promise<void>;
  addCocktailToMenuCategory: (categoryName: string, cocktailId: number, price?: number) => Promise<void>;
  removeCocktailFromMenuCategory: (categoryName: string, cocktailName: string, itemId?: number) => Promise<void>;
  addMenuCategory: (name: string, subtitle?: string) => Promise<void>;
  removeMenuCategory: (categoryName: string) => Promise<void>;
  addCustomBottle: (name: string, category: string, strength: number, origin?: string) => Promise<void>;
}

const BarContext = createContext<BarContextValue | null>(null);

const STORAGE_KEY = 'cocktaillab_session_v1';
const COCKTAILS_PER_PAGE = 80;
const INGREDIENTS_PER_PAGE = 150;

const LIVE_PLACEHOLDER_BAR: Bar = {
  id: 0,
  slug: '',
  name: 'Loading Bar…',
  subtitle: null,
  description: null,
  invite_code: null,
  status: 'active',
  is_public: false,
};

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

function createEmptyMenuForBar(bar: Bar, isEnabled = false): MenuPublic {
  return {
    is_enabled: isEnabled,
    bar: {
      name: bar.name,
      is_public: bar.is_public,
      slug: bar.slug,
      subtitle: bar.subtitle,
      description: bar.description,
    },
    updated_at: null,
    categories: [],
  };
}

function menuDetailsFromCocktail(cocktail: Cocktail | undefined) {
  return {
    slug: cocktail?.slug ?? null,
    public_id: cocktail?.public_id ?? null,
    image: toSameOriginImageUrl(cocktail?.images?.[0]?.url),
    tags: cocktail?.tags?.slice(0, 3).map((t) => t.name) ?? [],
    abv: cocktail?.abv ?? null,
    glass: cocktail?.glass?.name ?? null,
  };
}

/** Fills in menu items whose recipe had not been loaded when the menu was mapped. */
function fillMenuFromCocktails(menu: MenuPublic, loaded: Cocktail[]): MenuPublic {
  const byId = new Map(loaded.map((c) => [c.id, c]));
  return {
    ...menu,
    categories: menu.categories.map((cat) => ({
      ...cat,
      items: cat.items.map((item) => {
        const matched =
          item.type === 'cocktail' && !item.slug && item.id !== undefined
            ? byId.get(item.id)
            : undefined;
        return matched
          ? {
              ...item,
              ...menuDetailsFromCocktail(matched),
              description: item.description ?? matched.description ?? null,
            }
          : item;
      }),
    })),
  };
}

function mapPrivateMenuToMenuPublic(
  privateMenu: PrivateMenu,
  bar: Bar,
  barCocktails: Cocktail[]
): MenuPublic {
  return {
    is_enabled: privateMenu.is_enabled,
    bar: {
      name: bar.name,
      is_public: bar.is_public,
      slug: bar.slug,
      subtitle: bar.subtitle,
      description: bar.description,
    },
    updated_at: privateMenu.updated_at,
    categories: privateMenu.categories.map((cat) => ({
      name: cat.name,
      sort: cat.sort,
      is_enabled: cat.is_enabled,
      items: cat.items.map((item) => {
        const matched =
          item.type === 'cocktail' ? barCocktails.find((c) => c.id === item.id) : undefined;
        return {
          id: item.id,
          type: item.type,
          sort: item.sort,
          name: item.name,
          ...menuDetailsFromCocktail(matched),
          description: item.description ?? matched?.description ?? null,
          is_bar_inventory_aware: item.is_bar_inventory_aware,
          price: item.price
            ? {
                price: item.price.price,
                formatted_price: item.price.formatted_price,
                currency: item.price.currency,
              }
            : null,
        };
      }),
    })),
  };
}

function resolveCurrencyCode(raw: string | undefined | null, fallback = 'USD'): string {
  const candidate = (raw ?? '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(candidate) ? candidate : fallback;
}

function buildUpdateMenuPayload(
  currentMenu: MenuPublic,
  isEnabled: boolean,
  bar: Bar,
  barCocktails: Cocktail[]
): UpdateMenuPayload {
  const defaultCurrency = resolveCurrencyCode(bar.settings?.default_currency, 'USD');

  return {
    is_enabled: isEnabled,
    categories: currentMenu.categories.map((cat, catIdx) => {
      const items = cat.items
        .map((item, itemIdx) => {
          const resolvedId =
            item.id ??
            barCocktails.find((c) => c.slug === item.slug || c.name === item.name)?.id;
          if (typeof resolvedId !== 'number' || !Number.isFinite(resolvedId)) {
            return null;
          }
          const numericPrice = Number(item.price?.price);
          return {
            id: resolvedId,
            type: item.type,
            sort: itemIdx + 1,
            price: Number.isFinite(numericPrice) ? numericPrice : 0,
            currency: resolveCurrencyCode(item.price?.currency, defaultCurrency),
            is_bar_inventory_aware: Boolean(item.is_bar_inventory_aware ?? false),
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

      return {
        name: cat.name.trim(),
        sort: catIdx + 1,
        is_enabled: cat.is_enabled ?? true,
        items,
      };
    }),
  };
}

export function BarProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => loadSession(), []);
  const isInitialDemo = initial.mode === 'demo';

  const [mode, setMode] = useState<'demo' | 'live'>(initial.mode);
  const [apiUrl, setApiUrl] = useState<string>(initial.apiUrl);
  const [token, setToken] = useState<string | null>(initial.token);
  const [user, setUser] = useState<UserProfile | null>(
    isInitialDemo ? { id: 1, name: 'Darrin', email: 'host@cocktaillab.local' } : null
  );
  const [bars, setBars] = useState<Bar[]>(isInitialDemo ? DEMO_BARS : []);
  const [activeBarId, setActiveBarIdState] = useState<number>(initial.barId ?? 1);
  const [unit, setUnitState] = useState<UnitSystem>(initial.unit);

  const [cocktails, setCocktails, cocktailsRef] = useStateWithRef<Cocktail[]>(
    isInitialDemo ? DEMO_COCKTAILS : []
  );
  const [ingredients, setIngredients, ingredientsRef] = useStateWithRef<Ingredient[]>(
    isInitialDemo ? DEMO_INGREDIENTS : []
  );
  const [collections, setCollections] = useState<Collection[]>(
    isInitialDemo ? DEMO_COLLECTIONS : []
  );
  const [recommendedIngredients, setRecommendedIngredients] = useState<RecommendedIngredient[]>(
    isInitialDemo ? DEMO_RECOMMENDED_INGREDIENTS : []
  );
  const [menu, setMenu] = useState<MenuPublic>(() =>
    isInitialDemo ? DEMO_MENU : createEmptyMenuForBar(LIVE_PLACEHOLDER_BAR, false)
  );
  const [menuEnabled, setMenuEnabled] = useState<boolean>(isInitialDemo);
  const [menuSaving, setMenuSaving] = useState<boolean>(false);
  const [liveStats, setLiveStats] = useState<BarTotalStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>(
    isInitialDemo ? 'complete' : 'loading'
  );
  const [error, setError] = useState<string | null>(null);
  // Bumped whenever a new load starts or the session ends, so older loads stop updating state.
  const loadSeqRef = useRef(0);
  const loadedBarIdRef = useRef<number | null>(null);
  const ingredientsLoadRef = useRef<Promise<boolean>>(Promise.resolve(false));

  const cancelLiveLoad = () => {
    loadSeqRef.current += 1;
    loadedBarIdRef.current = null;
    ingredientsLoadRef.current = Promise.resolve(false);
  };

  useEffect(
    () => () => {
      loadSeqRef.current += 1;
    },
    []
  );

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
    () =>
      bars.find((b) => b.id === activeBarId) ??
      bars[0] ??
      (mode === 'demo' ? DEMO_BARS[0] : LIVE_PLACEHOLDER_BAR),
    [bars, activeBarId, mode]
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
      total_collections: mode === 'demo' ? 4 : collections.length,
      total_bar_members: mode === 'demo' ? 2 : 0,
      avg_pour_cost: Math.round(avgCost * 100) / 100,
    };
  }, [mode, liveStats, ingredients, computedCocktails, collections.length]);

  const dynamicRecommendations = useMemo(() => {
    if (mode === 'live') return recommendedIngredients;
    const shelfSet = new Set(ingredients.filter((i) => i.in_bar_shelf).map((i) => i.id));
    return DEMO_RECOMMENDED_INGREDIENTS.filter((r) => !shelfSet.has(r.id));
  }, [mode, recommendedIngredients, ingredients]);

  const loadLiveBarData = async (
    barIdToLoad: number,
    activeClient: BarAssistantClient,
    targetBarOverride?: Bar
  ) => {
    const loadId = ++loadSeqRef.current;
    const isCurrent = () => loadSeqRef.current === loadId;
    // Refreshing the bar on screen updates it in place, so the list does not shrink to one page.
    const isReload = loadedBarIdRef.current === barIdToLoad;
    if (!isReload) loadedBarIdRef.current = null;
    const priorCocktailIds = new Set(cocktailsRef.current.map((c) => c.id));
    const priorIngredientIds = new Set(ingredientsRef.current.map((i) => i.id));

    setIsLoading(true);
    setCatalogStatus('loading');
    setError(null);
    const targetBar =
      targetBarOverride ?? bars.find((b) => b.id === barIdToLoad) ?? activeBar;
    try {
      activeClient.updateConfig({ barId: barIdToLoad });
      const cocktailsLoad = loadCatalog<Cocktail>({
        fetchPage: (page) => activeClient.getCocktails({ perPage: COCKTAILS_PER_PAGE, page }),
        isCurrent,
        onPage: (items, page) => {
          setCocktails((prev) => (page === 1 && !isReload ? items : mergeById(prev, items)));
          if (page > 1) setMenu((prev) => fillMenuFromCocktails(prev, items));
        },
        onComplete: (ids) =>
          setCocktails((prev) => reconcileWithServer(prev, ids, priorCocktailIds)),
      });
      const ingredientsLoad = loadCatalog<Ingredient>({
        fetchPage: (page) => activeClient.getIngredients(INGREDIENTS_PER_PAGE, page),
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

      const [statsRes, cocktailsRes, ingredientsRes, recRes, menuRes, collectionsRes] =
        await Promise.allSettled([
          activeClient.getBarStats(barIdToLoad),
          cocktailsLoad.firstPage,
          ingredientsLoad.firstPage,
          activeClient.getRecommendedBarIngredients(barIdToLoad),
          activeClient.getMenu(),
          activeClient.getCollections(),
        ]);

      if (!isCurrent()) return;

      setLiveStats(statsRes.status === 'fulfilled' ? statsRes.value : null);
      if (cocktailsRes.status === 'rejected') setCocktails([]);
      if (ingredientsRes.status === 'rejected') setIngredients([]);
      loadedBarIdRef.current = barIdToLoad;
      setRecommendedIngredients(recRes.status === 'fulfilled' ? recRes.value : []);
      setCollections(collectionsRes.status === 'fulfilled' ? collectionsRes.value : []);

      if (menuRes.status === 'fulfilled') {
        setMenuEnabled(menuRes.value.is_enabled);
        setMenu(mapPrivateMenuToMenuPublic(menuRes.value, targetBar, cocktailsRef.current));
      } else {
        try {
          const publicMenu = await activeClient.getPublicMenu(targetBar.slug);
          if (!isCurrent()) return;
          setMenu({ ...publicMenu, is_enabled: true });
          setMenuEnabled(true);
        } catch {
          if (!isCurrent()) return;
          setMenu(createEmptyMenuForBar(targetBar, false));
          setMenuEnabled(false);
        }
      }
    } catch (err) {
      if (isCurrent()) {
        setError(err instanceof Error ? err.message : 'Failed to load bar data');
      }
    } finally {
      if (isCurrent()) setIsLoading(false);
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
            const targetBar =
              barList.find((b) => b.id === activeBarId) ?? barList[0];
            setActiveBarIdState(targetBar.id);
            await loadLiveBarData(targetBar.id, client, targetBar);
          } else {
            setCatalogStatus('complete');
          }
        } catch (err) {
          setCatalogStatus('incomplete');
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
      cancelLiveLoad();
      setMode('live');
      setCocktails([]);
      setIngredients([]);
      setCollections([]);
      setRecommendedIngredients([]);
      setLiveStats(null);
      if (barList.length > 0) {
        setBars(barList);
        setActiveBarIdState(barList[0].id);
        setMenu(createEmptyMenuForBar(barList[0], false));
        setMenuEnabled(false);
        await loadLiveBarData(barList[0].id, tempClient, barList[0]);
      } else {
        setBars([]);
        setCatalogStatus('complete');
        setMenu(createEmptyMenuForBar(LIVE_PLACEHOLDER_BAR, false));
        setMenuEnabled(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const updateProfile = async (payload: { name: string; email: string }) => {
    if (mode !== 'live' || !token) {
      throw new Error('Sign in to your live Bar Assistant server to update your account.');
    }
    const trimmedName = payload.name.trim();
    const trimmedEmail = payload.email.trim();
    await client.updateProfile({ name: trimmedName, email: trimmedEmail });
    try {
      const refreshed = await client.getProfile();
      setUser(refreshed);
    } catch {
      setUser((prev) => ({
        id: prev?.id ?? 0,
        name: trimmedName,
        email: trimmedEmail,
      }));
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (mode !== 'live' || !token) {
      throw new Error('Sign in to your live Bar Assistant server to change your password.');
    }
    await client.changePassword({
      current_password: currentPassword,
      new_password: newPassword,
      new_password_confirmation: newPassword,
    });

    const loginEmail = user?.email?.trim();
    if (loginEmail) {
      try {
        const tempClient = new BarAssistantClient({
          baseUrl: apiUrl,
          token: null,
          barId: null,
        });
        const auth = await tempClient.login(loginEmail, newPassword);
        setToken(auth.token);
      } catch {
        setToken(null);
        throw new Error(
          'Your password was changed, but automatic sign-in failed. Please sign back in with your new password.'
        );
      }
    }
  };

  const switchToDemoMode = () => {
    cancelLiveLoad();
    setIsLoading(false);
    setCatalogStatus('complete');
    setMode('demo');
    setToken(null);
    setError(null);
    setUser({ id: 1, name: 'Darrin', email: 'host@cocktaillab.local' });
    setBars(DEMO_BARS);
    setActiveBarIdState(DEMO_BARS[0].id);
    setCocktails(DEMO_COCKTAILS);
    setIngredients(DEMO_INGREDIENTS);
    setCollections(DEMO_COLLECTIONS);
    setRecommendedIngredients(DEMO_RECOMMENDED_INGREDIENTS);
    setMenu(DEMO_MENU);
    setMenuEnabled(true);
    setMenuSaving(false);
    setLiveStats(null);
  };

  const setActiveBarId = (barId: number) => {
    setActiveBarIdState(barId);
    if (mode === 'live' && token) {
      const targetBar = bars.find((b) => b.id === barId);
      void loadLiveBarData(barId, client, targetBar);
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

  const markIngredientAllOut = async (ingredientId: number) => {
    const target = ingredients.find((i) => i.id === ingredientId);
    if (!target) return;

    const priorShelf = target.in_bar_shelf;
    const priorShopping = target.in_shopping_list;

    setIngredients((prev) =>
      prev.map((i) =>
        i.id === ingredientId
          ? { ...i, in_bar_shelf: false, in_shopping_list: true }
          : i
      )
    );

    if (mode === 'live') {
      try {
        await client.batchRemoveFromBarShelf(activeBar.id, [ingredientId]);
        if (user && !priorShopping) {
          await client.batchAddShoppingList(user.id, [ingredientId]);
        }
        await loadLiveBarData(activeBar.id, client);
      } catch (err) {
        setIngredients((prev) =>
          prev.map((i) =>
            i.id === ingredientId
              ? { ...i, in_bar_shelf: priorShelf, in_shopping_list: priorShopping }
              : i
          )
        );
        const msg = err instanceof Error ? err.message : 'Failed to mark bottle as all out';
        setError(msg);
        throw err;
      }
    }
  };

  const deleteIngredient = async (ingredientId: number) => {
    if (mode === 'live') {
      await client.deleteIngredient(ingredientId);
      setIngredients((prev) => prev.filter((i) => i.id !== ingredientId));
      await loadLiveBarData(activeBar.id, client);
      return;
    }

    setIngredients((prev) => prev.filter((i) => i.id !== ingredientId));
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

  const waitForAllIngredients = async (): Promise<boolean> => {
    let pending: Promise<boolean>;
    let loaded: boolean;
    do {
      pending = ingredientsLoadRef.current;
      loaded = await pending;
    } while (pending !== ingredientsLoadRef.current);
    return loaded;
  };

  const scanShelfPhoto = async (file: File): Promise<ShelfPhotoResult> => {
    // Bottles missing from this list look new and get rolled back off the shelf below,
    // so a scan must never start from a partial list.
    if (mode === 'live' && !(await waitForAllIngredients())) {
      throw new Error('Your full ingredient list has not loaded. Reload the page and scan again.');
    }
    const previousShelfIds = new Set(
      ingredientsRef.current.filter((i) => i.in_bar_shelf).map((i) => i.id)
    );

    if (mode === 'live') {
      const res = await client.scanShelfFromPhoto(file);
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
        await client.batchRemoveFromBarShelf(activeBar.id, newlyDetectedIds).catch(() => undefined);
      }

      return {
        matched,
        unmatched: res.unmatched,
      };
    }

    // Demo simulation: detect Green Chartreuse & Absinthe Verte for confirmation
    await new Promise((r) => setTimeout(r, 900));
    const demoIds = [14, 25];
    const matched = demoIds.map((id) => {
      const ing = ingredients.find((i) => i.id === id);
      return {
        id,
        name: ing?.name ?? (id === 14 ? 'Green Chartreuse' : 'Absinthe Verte'),
        slug: ing?.slug,
        alreadyInShelf: previousShelfIds.has(id),
      };
    });
    return { matched, unmatched: [] };
  };

  const confirmScannedBottles = async (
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

    if (ingredientIds.length === 0 && cleanUnmatched.length === 0) return;

    if (mode === 'live') {
      const createdIds: number[] = [];
      for (const name of cleanUnmatched) {
        const created = await client.createIngredient({ name });
        createdIds.push(created.id);
      }
      const allIds = Array.from(new Set([...ingredientIds, ...createdIds]));
      if (allIds.length > 0) {
        await client.batchAddToBarShelf(activeBar.id, allIds);
      }
      await loadLiveBarData(activeBar.id, client);
      return;
    }

    const idSet = new Set(ingredientIds);
    const createdDemo: Ingredient[] = cleanUnmatched.map((name, idx) => ({
      id: Date.now() + idx,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name,
      strength: 0,
      origin: 'AI Shelf Scan',
      category: 'Spirits',
      description: 'Added to your bar cellar from AI shelf scan.',
      color: '#e2b86b',
      cocktails_count: 0,
      in_bar_shelf: true,
      in_shopping_list: false,
    }));

    setIngredients((prev) => [
      ...createdDemo,
      ...prev.map((i) => (idSet.has(i.id) ? { ...i, in_bar_shelf: true } : i)),
    ]);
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
        await loadLiveBarData(newest.id, client, newest);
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
        await loadLiveBarData(newest.id, client, newest);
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
    // A delete shifts the pages still to come, which would skip a recipe. Start over.
    if (mode === 'live' && catalogStatus === 'loading') {
      await loadLiveBarData(activeBar.id, client);
    }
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

  const persistMenu = async (nextMenu: MenuPublic, nextEnabled: boolean) => {
    const prevMenu = menu;
    const prevEnabled = menuEnabled;

    setMenu({ ...nextMenu, is_enabled: nextEnabled });
    setMenuEnabled(nextEnabled);

    if (mode !== 'live') {
      return;
    }

    setMenuSaving(true);
    setError(null);
    try {
      const payload = buildUpdateMenuPayload(nextMenu, nextEnabled, activeBar, cocktails);
      await client.updateMenu(payload);
      const fresh = await client.getMenu();
      setMenuEnabled(fresh.is_enabled);
      setMenu(mapPrivateMenuToMenuPublic(fresh, activeBar, cocktailsRef.current));
    } catch (err) {
      setMenu(prevMenu);
      setMenuEnabled(prevEnabled);
      setError(err instanceof Error ? err.message : 'Failed to save menu');
      throw err;
    } finally {
      setMenuSaving(false);
    }
  };

  const toggleMenuEnabled = async (enabled: boolean) => {
    await persistMenu(menu, enabled);
  };

  const addCocktailToMenuCategory = async (
    categoryName: string,
    cocktailId: number,
    price = 16
  ) => {
    const cocktail = cocktails.find((c) => c.id === cocktailId);
    if (!cocktail) return;

    const currency = resolveCurrencyCode(activeBar.settings?.default_currency, 'USD');
    const numericPrice = Number.isFinite(Number(price)) ? Number(price) : 0;

    const nextMenu: MenuPublic = {
      ...menu,
      updated_at: new Date().toISOString(),
      categories: menu.categories.map((cat) => {
        if (cat.name !== categoryName) return cat;
        if (
          cat.items.some(
            (i) => i.id === cocktail.id || (cocktail.slug && i.slug === cocktail.slug)
          )
        ) {
          return cat;
        }
        return {
          ...cat,
          items: [
            ...cat.items,
            {
              id: cocktail.id,
              type: 'cocktail',
              sort: cat.items.length + 1,
              name: cocktail.name,
              slug: cocktail.slug,
              public_id: cocktail.public_id,
              description:
                cocktail.ingredients?.map((i) => i.ingredient.name).join(', ') ||
                cocktail.description,
              image: toSameOriginImageUrl(cocktail.images?.[0]?.url),
              is_bar_inventory_aware: false,
              tags: cocktail.tags?.slice(0, 3).map((t) => t.name) ?? [],
              abv: cocktail.abv,
              glass: cocktail.glass?.name ?? null,
              price: {
                price: numericPrice,
                formatted_price: `$${numericPrice}`,
                currency,
              },
            },
          ],
        };
      }),
    };

    await persistMenu(nextMenu, menuEnabled);
  };

  const removeCocktailFromMenuCategory = async (
    categoryName: string,
    cocktailName: string,
    itemId?: number
  ) => {
    const nextMenu: MenuPublic = {
      ...menu,
      updated_at: new Date().toISOString(),
      categories: menu.categories.map((cat) =>
        cat.name !== categoryName
          ? cat
          : {
              ...cat,
              items: cat.items.filter((i) =>
                itemId !== undefined && i.id !== undefined
                  ? i.id !== itemId
                  : i.name !== cocktailName
              ),
            }
      ),
    };

    await persistMenu(nextMenu, menuEnabled);
  };

  const addMenuCategory = async (name: string, subtitle?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (menu.categories.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      return;
    }

    const nextMenu: MenuPublic = {
      ...menu,
      updated_at: new Date().toISOString(),
      categories: [
        ...menu.categories,
        {
          id: Date.now(),
          name: trimmed,
          subtitle,
          sort: menu.categories.length + 1,
          is_enabled: true,
          items: [],
        },
      ],
    };

    await persistMenu(nextMenu, menuEnabled);
  };

  const removeMenuCategory = async (categoryName: string) => {
    const nextMenu: MenuPublic = {
      ...menu,
      updated_at: new Date().toISOString(),
      categories: menu.categories.filter((cat) => cat.name !== categoryName),
    };

    await persistMenu(nextMenu, menuEnabled);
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
        menuEnabled,
        menuSaving,
        unit,
        isLoading,
        catalogStatus,
        error,
        setUnit: setUnitState,
        setActiveBarId,
        toggleFavorite,
        toggleIngredientInShelf,
        toggleIngredientInShoppingList,
        markIngredientAllOut,
        deleteIngredient,
        rateCocktail,
        connectLiveServer,
        updateProfile,
        changePassword,
        switchToDemoMode,
        refreshData,
        scanShelfPhoto,
        confirmScannedBottles,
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
        toggleMenuEnabled,
        addCocktailToMenuCategory,
        removeCocktailFromMenuCategory,
        addMenuCategory,
        removeMenuCategory,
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
