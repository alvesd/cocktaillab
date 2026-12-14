import { useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  Flame,
  GlassWater,
  Heart,
  Pencil,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useBar } from '../context/BarContext';
import { formatAmount } from '../data/demoData';
import { toSameOriginImageUrl } from '../utils/imageUrl';
import type { Cocktail } from '../types/barAssistant';

interface CocktailDetailModalProps {
  cocktail: Cocktail | null;
  onClose: () => void;
  onEdit?: (cocktail: Cocktail) => void;
}

export function CocktailDetailModal({ cocktail, onClose, onEdit }: CocktailDetailModalProps) {
  const {
    unit,
    setUnit,
    toggleFavorite,
    toggleIngredientInShelf,
    toggleIngredientInShoppingList,
    rateCocktail,
    deleteCocktail,
    ingredients,
  } = useBar();
  const [scale, setScale] = useState<number>(1);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [savedNotes, setSavedNotes] = useState<Record<number, string[]>>({
    1: ['Smoked glass with applewood chip — incredible aroma with the Laphroaig float.'],
    2: ['Carpano Antica really elevates the richness here.'],
  });

  if (!cocktail) {
    return <ModalDialog open={false} onClose={onClose} title="" children={null} />;
  }

  const imageUrl =
    toSameOriginImageUrl(cocktail.images?.[0]?.url) ||
    'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=900&q=80';

  const notes = savedNotes[cocktail.id] ?? [];

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteDraft.trim()) return;
    setSavedNotes((prev) => ({
      ...prev,
      [cocktail.id]: [noteDraft.trim(), ...(prev[cocktail.id] ?? [])],
    }));
    setNoteDraft('');
  };

  return (
    <ModalDialog
      open={Boolean(cocktail)}
      onClose={onClose}
      title={cocktail.name}
      subtitle={[cocktail.origin_bar || cocktail.source, cocktail.year ? `Est. ${cocktail.year}` : null]
        .filter(Boolean)
        .join(' · ')}
      maxWidthClass="max-w-4xl"
    >
      <div className="grid gap-6 md:grid-cols-12">
        {/* Left column: Photo + Specs + Taste Profile */}
        <div className="space-y-4 md:col-span-5">
          <div className="relative overflow-hidden rounded-xl border border-[#e2b86b]/20">
            <img
              src={imageUrl}
              alt={cocktail.name}
              className="h-64 w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {cocktail.glass && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#e2b86b]/30 bg-black/60 px-2.5 py-0.5 text-[11px] text-[#f3d79e]">
                    <GlassWater className="h-3 w-3" />
                    {cocktail.glass.name}
                  </span>
                )}
                {cocktail.method && (
                  <span className="rounded-full border border-white/15 bg-black/60 px-2.5 py-0.5 text-[11px] text-[#f4efe6]">
                    {cocktail.method.name}
                  </span>
                )}
                {cocktail.abv !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#e2b86b]/30 bg-black/60 px-2.5 py-0.5 text-[11px] text-[#e2b86b]">
                    <Flame className="h-3 w-3" />
                    {cocktail.abv}% ABV
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Quick metrics */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-2.5 text-center">
              <div className="text-[10px] tracking-wider text-[#b5aba0] uppercase">Pour Cost</div>
              <div className="mt-0.5 font-display text-lg font-semibold text-[#e2b86b]">
                ${((cocktail.pour_cost ?? 3.25) * scale).toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-2.5 text-center">
              <div className="text-[10px] tracking-wider text-[#b5aba0] uppercase">Volume</div>
              <div className="mt-0.5 font-display text-lg font-semibold text-[#f4efe6]">
                {Math.round(cocktail.volume_ml * scale)} ml
              </div>
            </div>
            <div className="rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-2.5 text-center">
              <div className="text-[10px] tracking-wider text-[#b5aba0] uppercase">Calories</div>
              <div className="mt-0.5 font-display text-lg font-semibold text-[#f4efe6]">
                {Math.round(cocktail.calories * scale)}
              </div>
            </div>
          </div>

          {/* Taste profile */}
          {cocktail.taste_profile && cocktail.taste_profile.length > 0 && (
            <div className="rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-4">
              <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#e2b86b] uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                Taste Profile
              </div>
              <div className="space-y-2.5">
                {cocktail.taste_profile.map((t) => (
                  <div key={t.label}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-[#d8d0c5]">{t.label}</span>
                      <span className="text-[#b5aba0]">{t.score}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#c88d3a] to-[#f3d79e]"
                        style={{ width: `${t.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right column: Recipe, Scale, Ingredients, Instructions, Notes */}
        <div className="space-y-5 md:col-span-7">
          {cocktail.description && (
            <p className="text-sm leading-relaxed text-[#d8d0c5]">{cocktail.description}</p>
          )}

          {/* Action bar: Favorite, Rating, Units & Batch Scale */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleFavorite(cocktail.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  cocktail.is_favorited
                    ? 'border-[#e2b86b]/50 bg-[#e2b86b]/15 text-[#f3d79e]'
                    : 'border-white/10 bg-white/5 text-[#b5aba0] hover:text-[#f4efe6]'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${cocktail.is_favorited ? 'fill-[#e2b86b]' : ''}`} />
                {cocktail.is_favorited ? 'Favorited' : 'Favorite'}
              </button>

              <div className="flex items-center gap-0.5 pl-1" aria-label="Rate cocktail">
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = (cocktail.rating?.user ?? Math.round(cocktail.rating?.average ?? 0)) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => void rateCocktail(cocktail.id, star)}
                      aria-label={`Rate ${star} stars`}
                      className="p-0.5 text-[#e2b86b] transition hover:scale-110"
                    >
                      <Star className={`h-4 w-4 ${filled ? 'fill-[#e2b86b]' : 'opacity-35'}`} />
                    </button>
                  );
                })}
              </div>

              {onEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(cocktail);
                  }}
                  aria-label="Edit cocktail"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[11px] font-medium text-[#d8d0c5] hover:border-[#e2b86b]/50 hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  await deleteCocktail(cocktail.id);
                  onClose();
                }}
                aria-label="Delete cocktail"
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-[#9b9186] hover:border-rose-400/40 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-[#e2b86b]/20 bg-[#0e0e10] p-0.5 text-[11px]">
                {[1, 2, 4].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScale(s)}
                    className={`rounded-md px-2 py-0.5 font-semibold transition ${
                      scale === s ? 'bg-[#e2b86b] text-[#12100c]' : 'text-[#b5aba0] hover:text-white'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
              <div className="flex rounded-lg border border-[#e2b86b]/20 bg-[#0e0e10] p-0.5 text-[11px]">
                {(['oz', 'ml', 'cl'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`rounded-md px-2 py-0.5 font-semibold uppercase transition ${
                      unit === u ? 'bg-[#e2b86b] text-[#12100c]' : 'text-[#b5aba0] hover:text-white'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Ingredients list */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-[0.14em] text-[#e2b86b] uppercase">
                Ingredients
              </h2>
              <span className="text-xs text-[#b5aba0]">
                {cocktail.in_bar_shelf ? 'All bottles ready on shelf' : 'Missing bottle(s)'}
              </span>
            </div>
            <ul className="divide-y divide-[#e2b86b]/10 rounded-xl border border-[#e2b86b]/15 bg-[#151519]">
              {(cocktail.ingredients ?? []).map((item) => {
                const fullIng = ingredients.find((i) => i.id === item.ingredient.id);
                const inShelf = item.in_bar_shelf ?? fullIng?.in_bar_shelf ?? false;
                const inShop = fullIng?.in_shopping_list ?? false;

                return (
                  <li
                    key={`${item.ingredient.id}-${item.sort}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      {inShelf ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-label="In stock" />
                      ) : (
                        <CircleAlert className="h-4 w-4 shrink-0 text-amber-400" aria-label="Missing from shelf" />
                      )}
                      <div>
                        <span className="font-medium text-[#f4efe6]">{item.ingredient.name}</span>
                        {item.note && (
                          <span className="ml-2 text-xs text-[#b5aba0]">({item.note})</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#f3d79e]">
                        {formatAmount(item.amount, item.units, unit, scale)}
                      </span>
                      {!inShelf && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void toggleIngredientInShelf(item.ingredient.id)}
                            className="rounded-md border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                          >
                            + Shelf
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleIngredientInShoppingList(item.ingredient.id)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              inShop
                                ? 'border-[#e2b86b]/50 bg-[#e2b86b]/15 text-[#f3d79e]'
                                : 'border-white/15 bg-white/5 text-[#b5aba0] hover:text-white'
                            }`}
                          >
                            <ShoppingBag className="h-3 w-3" />
                            {inShop ? 'Listed' : 'Shop'}
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Preparation */}
          <div>
            <h2 className="mb-2 text-xs font-semibold tracking-[0.14em] text-[#e2b86b] uppercase">
              Preparation
            </h2>
            <div className="whitespace-pre-line rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-4 text-sm leading-relaxed text-[#dfd7cc]">
              {cocktail.instructions}
            </div>
            {cocktail.garnish && (
              <p className="mt-2 text-xs text-[#b5aba0]">
                <span className="font-semibold text-[#e2b86b]">Garnish:</span> {cocktail.garnish}
              </p>
            )}
          </div>

          {/* Tasting Journal */}
          <div>
            <h2 className="mb-2 text-xs font-semibold tracking-[0.14em] text-[#e2b86b] uppercase">
              Tasting Journal
            </h2>
            <form onSubmit={handleSaveNote} className="flex gap-2">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Log a garnish tweak, bottle pairing, or tasting note..."
                className="flex-1 rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2 text-xs text-[#f4efe6] placeholder-[#8b8177] focus:border-[#e2b86b] focus:outline-none"
              />
              <button type="submit" className="btn-gold rounded-xl px-4 py-2 text-xs">
                Save Note
              </button>
            </form>
            {notes.length > 0 && (
              <ul className="mt-2.5 space-y-2">
                {notes.map((n, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-white/10 bg-[#151519]/80 px-3.5 py-2 text-xs text-[#d8d0c5]"
                  >
                    {n}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
