import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  GlassWater,
  Globe,
  Heart,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { CatalogStatusNotice } from '../components/CatalogStatusNotice';
import { useBar } from '../context/BarContext';
import { toSameOriginImageUrl } from '../utils/imageUrl';
import type { Cocktail } from '../types/barAssistant';

interface CocktailsViewProps {
  onSelectCocktail: (cocktail: Cocktail) => void;
  onCreateCocktail: () => void;
  onImportRecipe: () => void;
}

const FILTER_TAGS = ['All', 'Spirit-Forward', 'Smoky', 'Citrus', 'Bitter', 'Herbal', 'Low ABV', 'Modern Classic'];

export function CocktailsView({
  onSelectCocktail,
  onCreateCocktail,
  onImportRecipe,
}: CocktailsViewProps) {
  const { cocktails, toggleFavorite } = useBar();
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('All');
  const [makeableOnly, setMakeableOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cocktails.filter((c) => {
      if (makeableOnly && !c.in_bar_shelf) return false;
      if (favoritesOnly && !c.is_favorited) return false;
      if (selectedTag !== 'All') {
        const hasTag = c.tags?.some((t) => t.name.toLowerCase() === selectedTag.toLowerCase());
        if (!hasTag) return false;
      }
      if (q) {
        const inName = c.name.toLowerCase().includes(q);
        const inDesc = (c.description ?? '').toLowerCase().includes(q);
        const inIng = c.ingredients?.some((i) => i.ingredient.name.toLowerCase().includes(q));
        if (!inName && !inDesc && !inIng) return false;
      }
      return true;
    });
  }, [cocktails, search, selectedTag, makeableOnly, favoritesOnly]);

  const makeableCount = cocktails.filter((c) => c.in_bar_shelf).length;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#f4efe6]">Cocktail Library</h1>
          <p className="mt-1 text-sm text-[#b5aba0]">
            Filter by flavor, spirit, or what you can pour right now from your shelf.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9b9186]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cocktails or spirits..."
              aria-label="Search cocktails"
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] py-2 pr-3 pl-9 text-xs text-[#f4efe6] placeholder-[#8b8177] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setMakeableOnly((v) => !v)}
            aria-pressed={makeableOnly}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              makeableOnly
                ? 'border-[#e2b86b] bg-[#e2b86b]/18 text-[#f3d79e]'
                : 'border-[#e2b86b]/20 bg-[#151519] text-[#d8d0c5] hover:border-[#e2b86b]/45'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            Can Make Now ({makeableCount})
          </button>

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            aria-pressed={favoritesOnly}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              favoritesOnly
                ? 'border-[#e2b86b] bg-[#e2b86b]/18 text-[#f3d79e]'
                : 'border-[#e2b86b]/20 bg-[#151519] text-[#d8d0c5] hover:border-[#e2b86b]/45'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-[#e2b86b] text-[#e2b86b]' : ''}`} />
            Favorites
          </button>

          <button
            type="button"
            onClick={onImportRecipe}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e2b86b]/35 bg-[#e2b86b]/12 px-3 py-2 text-xs font-medium text-[#f3d79e] transition hover:bg-[#e2b86b]/20"
          >
            <Globe className="h-3.5 w-3.5" />
            Import URL / AI
          </button>

          <button
            type="button"
            onClick={onCreateCocktail}
            className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            New Cocktail
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {FILTER_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setSelectedTag(tag)}
            className={`rounded-full border px-3.5 py-1 text-xs font-medium transition ${
              selectedTag === tag
                ? 'border-[#e2b86b] bg-[#e2b86b] text-[#12100c]'
                : 'border-[#e2b86b]/20 bg-[#151519] text-[#b5aba0] hover:border-[#e2b86b]/45 hover:text-[#f4efe6]'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      <CatalogStatusNotice noun="recipes" />

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <p className="font-display text-2xl text-[#f4efe6]">No cocktails match your current filter</p>
          <p className="mt-1 text-xs text-[#b5aba0]">
            Try clearing your search or turning off the &ldquo;Can Make Now&rdquo; filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((cocktail) => {
            const missingCount =
              cocktail.ingredients?.filter((i) => !i.optional && !i.in_bar_shelf).length ?? 0;

            return (
              <article
                key={cocktail.id}
                className="glass-card glass-card-hover group flex flex-col overflow-hidden rounded-2xl"
              >
                <div className="relative h-48 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onSelectCocktail(cocktail)}
                    className="block h-full w-full text-left"
                  >
                    <img
                      src={
                        toSameOriginImageUrl(cocktail.images?.[0]?.url) ||
                        'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=800&q=80'
                      }
                      alt={cocktail.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#121215] via-black/20 to-transparent" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFavorite(cocktail.id)}
                    aria-label={cocktail.is_favorited ? 'Remove favorite' : 'Add favorite'}
                    className="absolute top-3 right-3 rounded-full border border-white/15 bg-black/55 p-2 text-[#f4efe6] backdrop-blur-md transition hover:border-[#e2b86b]/60"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        cocktail.is_favorited ? 'fill-[#e2b86b] text-[#e2b86b]' : 'text-[#d8d0c5]'
                      }`}
                    />
                  </button>

                  <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                    {cocktail.in_bar_shelf ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-950/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 backdrop-blur-sm">
                        <CheckCircle2 className="h-3 w-3" />
                        In Stock
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-950/80 px-2.5 py-0.5 text-[11px] font-medium text-amber-200 backdrop-blur-sm">
                        <CircleAlert className="h-3 w-3" />
                        Missing {missingCount || 1}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectCocktail(cocktail)}
                  className="flex flex-1 flex-col justify-between p-4 text-left"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-display text-2xl font-semibold text-[#f4efe6] group-hover:text-[#f3d79e]">
                        {cocktail.name}
                      </h2>
                      {cocktail.rating && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#e2b86b]">
                          <Star className="h-3.5 w-3.5 fill-[#e2b86b]" />
                          {cocktail.rating.average.toFixed(1)}
                        </span>
                      )}
                    </div>
                    {cocktail.description && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#b5aba0]">
                        {cocktail.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#e2b86b]/12 pt-3 text-[11px] text-[#b5aba0]">
                    <span className="inline-flex items-center gap-1">
                      <GlassWater className="h-3.5 w-3.5 text-[#e2b86b]" />
                      {cocktail.glass?.name ?? 'Coupe'}
                    </span>
                    <span className="font-medium text-[#d8d0c5]">
                      {cocktail.abv !== null ? `${cocktail.abv}% ABV` : '—'}
                    </span>
                    <span className="font-semibold text-[#e2b86b]">
                      ${(cocktail.pour_cost ?? 3.25).toFixed(2)}
                    </span>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
