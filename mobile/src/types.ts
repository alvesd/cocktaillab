export type UnitSystem = 'oz' | 'ml' | 'cl';

export interface Bar {
  id: number;
  slug: string;
  name: string;
  subtitle: string | null;
  description: string | null;
  is_public: boolean;
}

export interface BarTotalStats {
  total_cocktails: number;
  total_ingredients: number;
  total_bar_shelf_ingredients: number;
  total_bar_shelf_cocktails: number;
  total_favorited_cocktails: number;
}

export interface CocktailIngredient {
  sort: number;
  amount: number;
  units: string;
  optional: boolean;
  note: string | null;
  in_bar_shelf?: boolean;
  ingredient: {
    id: number;
    slug: string;
    name: string;
  };
}

export interface Cocktail {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  instructions: string;
  garnish: string | null;
  abv: number | null;
  volume_ml: number;
  in_bar_shelf: boolean;
  is_favorited: boolean;
  glass?: { id: number; name: string } | null;
  method?: { id: number; name: string } | null;
  images?: Array<{ id: number; url: string }>;
  tags?: Array<{ id: number; name: string }>;
  ingredients?: CocktailIngredient[];
}

export interface Ingredient {
  id: number;
  slug: string;
  name: string;
  strength: number;
  description: string | null;
  origin: string | null;
  color: string | null;
  in_bar_shelf: boolean;
  in_shopping_list: boolean;
}

export interface RecommendedIngredient {
  id: number;
  slug: string;
  name: string;
  potential_cocktails: number;
}

export interface ShelfScanMatch {
  id: number;
  name: string;
  confidence?: number;
  alreadyInShelf?: boolean;
}

export interface ShelfPhotoResult {
  matched: ShelfScanMatch[];
  unmatched: string[];
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
}

export function formatAmount(amount: number, units: string, targetUnit: UnitSystem, scale = 1): string {
  const scaled = amount * scale;
  const lower = units.toLowerCase();

  if (lower !== 'ml' && lower !== 'oz' && lower !== 'cl') {
    const rounded = Math.round(scaled * 10) / 10;
    return `${rounded} ${units}`;
  }

  let ml = scaled;
  if (lower === 'oz') ml = scaled * 30;
  if (lower === 'cl') ml = scaled * 10;

  if (targetUnit === 'ml') return `${Math.round(ml * 2) / 2} ml`;
  if (targetUnit === 'cl') return `${Math.round((ml / 10) * 10) / 10} cl`;
  return `${Math.round((ml / 30) * 100) / 100} oz`;
}
