export type UnitSystem = 'oz' | 'ml' | 'cl';

export interface Bar {
  id: number;
  slug: string;
  name: string;
  subtitle: string | null;
  description: string | null;
  invite_code: string | null;
  status: string;
  is_public: boolean;
  settings?: {
    default_units?: UnitSystem;
    default_currency?: string;
    standard_drink_region?: 'us' | 'uk';
  };
}

export interface BarTotalStats {
  total_cocktails: number;
  total_ingredients: number;
  total_favorited_cocktails: number;
  total_shelf_cocktails: number;
  total_bar_shelf_ingredients: number;
  total_bar_shelf_cocktails: number;
  total_collections: number;
  total_bar_members: number;
  avg_pour_cost?: number;
}

export interface ImageItem {
  id: number;
  url: string;
  placeholder_hash?: string | null;
  copyright?: string | null;
}

export interface TagItem {
  id: number;
  name: string;
}

export interface CocktailIngredient {
  sort: number;
  amount: number;
  amount_max?: number | null;
  units: string;
  optional: boolean;
  note: string | null;
  is_specified?: boolean;
  in_bar_shelf?: boolean;
  in_bar_shelf_as_substitute?: boolean;
  in_bar_shelf_as_variant?: boolean;
  ingredient: {
    id: number;
    slug: string;
    name: string;
  };
  substitutes?: Array<{
    ingredient: {
      id: number;
      slug: string;
      name: string;
    };
    in_bar_shelf?: boolean;
  }>;
}

export interface Cocktail {
  id: number;
  name: string;
  slug: string;
  instructions: string;
  garnish: string | null;
  description: string | null;
  source: string | null;
  public_id: string | null;
  abv: number | null;
  volume_ml: number;
  alcohol_units: number;
  calories: number;
  in_bar_shelf: boolean;
  is_favorited: boolean;
  author?: string | null;
  year?: number | null;
  origin_bar?: string | null;
  pour_cost?: number;
  taste_profile?: Array<{ label: string; score: number }>;
  glass?: {
    id: number;
    name: string;
  } | null;
  method?: {
    id: number;
    name: string;
    dilution_percentage: number;
  } | null;
  images?: ImageItem[];
  tags?: TagItem[];
  rating?: {
    user: number | null;
    average: number;
    total_votes: number;
  };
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
  category?: string;
  cocktails_count?: number;
  in_bar_shelf: boolean;
  in_shopping_list: boolean;
  distillery?: string | null;
  images?: ImageItem[];
  taste_descriptors?: Array<{ id: number; name: string }>;
}

export interface RecommendedIngredient {
  id: number;
  slug: string;
  name: string;
  potential_cocktails: number;
  category?: string;
  origin?: string | null;
}

export interface MenuCategory {
  id?: number;
  name: string;
  subtitle?: string;
  sort: number;
  items: Array<{
    type: 'cocktail' | 'ingredient';
    sort: number;
    name: string;
    slug: string | null;
    public_id: string | null;
    description: string | null;
    image: string | null;
    tags?: string[];
    abv?: number | null;
    glass?: string | null;
    price?: {
      price: number;
      formatted_price: string;
      currency: string;
    } | null;
  }>;
}

export interface MenuPublic {
  bar: {
    name: string;
    is_public: boolean;
    slug: string;
    subtitle: string | null;
    description: string | null;
  };
  updated_at: string | null;
  categories: MenuCategory[];
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
}

export interface ShelfPhotoResult {
  matched: Array<{ id: number; name: string; confidence: number }>;
  unmatched: string[];
}

export interface Collection {
  id: number;
  name: string;
  description: string | null;
  is_bar_shared: boolean;
  cocktails: number[];
}

export interface CreateCocktailInput {
  name: string;
  description?: string;
  instructions: string;
  garnish?: string;
  source?: string;
  author?: string;
  origin_bar?: string;
  glass_name?: string;
  method_name?: string;
  abv?: number;
  tags?: string[];
  image_url?: string;
  ingredients: Array<{
    ingredient_id: number;
    amount: number;
    units: string;
    optional?: boolean;
    note?: string;
  }>;
}

