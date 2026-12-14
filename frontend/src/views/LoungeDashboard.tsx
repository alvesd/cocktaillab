import { useRef } from 'react';
import {
  Camera,
  Check,
  Martini,
  Plus,
  ShoppingBag,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useBar } from '../context/BarContext';
import {
  ShelfScanConfirmModal,
  useShelfPhotoScanner,
} from '../components/ShelfScanConfirmModal';
import { toSameOriginImageUrl } from '../utils/imageUrl';
import type { Cocktail } from '../types/barAssistant';
import type { NavTab } from '../components/Navbar';

interface LoungeDashboardProps {
  onSelectCocktail: (cocktail: Cocktail) => void;
  onNavigate: (tab: NavTab) => void;
}

export function LoungeDashboard({ onSelectCocktail, onNavigate }: LoungeDashboardProps) {
  const {
    activeBar,
    stats,
    cocktails,
    ingredients,
    recommendedIngredients,
    menu,
    toggleIngredientInShoppingList,
    toggleIngredientInShelf,
    scanShelfPhoto,
    confirmScannedBottles,
  } = useBar();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const scanner = useShelfPhotoScanner({ scanShelfPhoto, confirmScannedBottles });

  const topRecommendation = recommendedIngredients[0];
  const topRecIngredient = topRecommendation
    ? ingredients.find((i) => i.id === topRecommendation.id)
    : null;

  // Flatten first 4 menu items for the mobile speakeasy preview
  const mobilePreviewItems = menu.categories.flatMap((cat) => cat.items).slice(0, 4);

  return (
    <div className="grid gap-7 lg:grid-cols-12">
      {/* Left 8 columns: KPIs, Next Bottle to Buy, Curated Bar Menu, AI Shelf Scanner */}
      <div className="space-y-6 lg:col-span-8">
        {/* Top KPI Row */}
        <section aria-label="Bar overview metrics" className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('cocktails')}
            className="glass-card glass-card-hover rounded-2xl p-4 text-center"
          >
            <div className="font-display text-4xl font-semibold text-[#f4efe6]">
              {stats.total_cocktails}
            </div>
            <div className="mt-1 text-xs text-[#b5aba0]">Recipes</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('shelf')}
            className="glass-card glass-card-hover rounded-2xl p-4 text-center"
          >
            <div className="font-display text-4xl font-semibold text-[#f4efe6]">
              {stats.total_bar_shelf_ingredients}
            </div>
            <div className="mt-1 text-xs text-[#b5aba0]">Bottles on Shelf</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('cocktails')}
            className="glass-card glass-card-hover rounded-2xl p-4 text-center"
          >
            <div className="font-display text-4xl font-semibold text-[#e2b86b]">
              {stats.total_bar_shelf_cocktails}
            </div>
            <div className="mt-1 text-xs text-[#b5aba0]">Makeable Tonight</div>
          </button>

          <div className="glass-card rounded-2xl p-4 text-center">
            <div className="font-display text-4xl font-semibold text-[#f4efe6]">
              ${(stats.avg_pour_cost ?? 3.15).toFixed(2)}
            </div>
            <div className="mt-1 text-xs text-[#b5aba0]">Avg Pour Cost</div>
          </div>
        </section>

        {/* Next Bottle to Buy Recommendation Banner */}
        {topRecommendation && (
          <section className="gold-banner rounded-2xl p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e2b86b]/30 bg-[#e2b86b]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#f3d79e]">
                  <Sparkles className="h-3 w-3" />
                  Next Bottle to Buy
                </div>
                <h2 className="mt-2 font-display text-2xl font-semibold text-[#f4efe6]">
                  Add {topRecommendation.name} — Unlocks {topRecommendation.potential_cocktails} new
                  cocktails in your bar
                </h2>
                <p className="mt-0.5 text-xs text-[#b5aba0]">
                  Calculated live from your {activeBar.name} shelf inventory.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleIngredientInShoppingList(topRecommendation.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#e2b86b]/45 bg-[#1a1814]/80 px-3.5 py-2 text-xs font-medium text-[#f3d79e] transition hover:bg-[#e2b86b]/15"
                >
                  {topRecIngredient?.in_shopping_list ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      On Shopping List
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-3.5 w-3.5" />
                      + Add to Shopping List
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void toggleIngredientInShelf(topRecommendation.id)}
                  className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Mark In Shelf
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Tonight's Bar Menu + AI Shelf Photo Scanner */}
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-wide text-[#f4efe6]">
                Tonight&apos;s Bar Menu
              </h2>
              <p className="text-xs text-[#b5aba0]">
                Curated sections served on your live public menu
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="text-xs font-medium text-[#e2b86b] hover:underline"
            >
              Open Full Guest Menu →
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {menu.categories.slice(0, 3).map((cat, idx) => {
              const cover =
                toSameOriginImageUrl(cat.items[0]?.image) ||
                'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=800&q=80';
              const sparklinePaths = [
                'M 2 18 Q 18 6, 34 14 T 66 8 T 98 12',
                'M 2 15 Q 20 18, 38 8 T 70 14 T 98 5',
                'M 2 12 Q 22 4, 42 16 T 72 6 T 98 14',
              ];
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="glass-card glass-card-hover group flex flex-col overflow-hidden rounded-2xl text-left"
                >
                  <div className="relative h-32 w-full overflow-hidden">
                    <img
                      src={cover}
                      alt={cat.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#121215] via-transparent to-transparent" />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#f4efe6]">
                        {cat.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#b5aba0]">{cat.items.length} Curated Pours</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[#e2b86b]/12 pt-3">
                      <span className="text-[11px] text-[#9b9186]">Taste Profile</span>
                      <svg
                        viewBox="0 0 100 22"
                        className="h-4 w-16 text-[#e2b86b]"
                        aria-hidden="true"
                      >
                        <path
                          d={sparklinePaths[idx % sparklinePaths.length]}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* AI Shelf Photo Scanner + Quick Makeable Strip */}
          <div className="grid gap-4 sm:grid-cols-12">
            <div className="glass-card rounded-2xl p-5 sm:col-span-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-semibold text-[#f4efe6]">
                  Scan Your Shelf (AI Photo)
                </h3>
                <Camera className="h-4 w-4 text-[#e2b86b]" />
              </div>
              <p className="mt-1 text-xs text-[#b5aba0]">
                Snap a photo of your liquor cabinet to detect bottles automatically via{' '}
                <code className="text-[#f3d79e]">/generate/shelf-from-photo</code>.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void scanner.handleFileChange(e)}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void scanner.handleFileChange(e)}
                className="hidden"
              />

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={scanner.scanning}
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#e2b86b]/45 bg-[#141418] px-3 py-5 text-center transition hover:border-[#e2b86b]/75 hover:bg-[#1a1814] disabled:opacity-60"
                >
                  <Camera className="h-5 w-5 text-[#e2b86b]" />
                  <span className="text-xs font-semibold text-[#f3d79e]">
                    {scanner.scanning ? 'Analyzing…' : 'Take Photo'}
                  </span>
                  <span className="text-[10px] text-[#9b9186]">Camera</span>
                </button>
                <button
                  type="button"
                  disabled={scanner.scanning}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#e2b86b]/40 bg-[#141418] px-3 py-5 text-center transition hover:border-[#e2b86b]/75 hover:bg-[#1a1814] disabled:opacity-60"
                >
                  <Upload className="h-5 w-5 text-[#e2b86b]" />
                  <span className="text-xs font-semibold text-[#f3d79e]">
                    {scanner.scanning ? 'Analyzing…' : 'Upload Photo'}
                  </span>
                  <span className="text-[10px] text-[#9b9186]">JPG, PNG, HEIC</span>
                </button>
              </div>

              {scanner.addedNames && scanner.addedNames.length > 0 && (
                <div className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
                  Confirmed &amp; added to shelf: <strong>{scanner.addedNames.join(', ')}</strong>
                </div>
              )}
            </div>

            {/* Ready to Pour Tonight */}
            <div className="glass-card rounded-2xl p-5 sm:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#f4efe6]">
                    Ready to Pour Tonight
                  </h3>
                  <p className="text-xs text-[#b5aba0]">
                    Top-rated cocktails with every bottle in stock
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('cocktails')}
                  className="text-xs font-medium text-[#e2b86b] hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="space-y-2.5">
                {cocktails
                  .filter((c) => c.in_bar_shelf)
                  .slice(0, 4)
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectCocktail(c)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#e2b86b]/12 bg-[#141418]/90 p-2.5 text-left transition hover:border-[#e2b86b]/40 hover:bg-[#191815]"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={
                            toSameOriginImageUrl(c.images?.[0]?.url) ||
                            'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=200&q=70'
                          }
                          alt={c.name}
                          className="h-11 w-11 rounded-lg object-cover"
                        />
                        <div>
                          <div className="font-display text-lg font-semibold leading-tight text-[#f4efe6]">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-[#b5aba0]">
                            {c.glass?.name ?? 'Coupe'} · {c.abv ?? 20}% ABV
                          </div>
                        </div>
                      </div>
                      <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                        In Stock
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Right 4 columns: Live Floating Mobile Guest Menu Preview */}
      <aside aria-label="Mobile guest menu preview" className="lg:col-span-4">
        <div className="sticky top-20 mx-auto max-w-[340px]">
          <div className="rounded-[2.4rem] border-[6px] border-[#26262c] bg-[#0c0c0e] p-5 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85),0_0_40px_-16px_rgba(226,184,107,0.22)]">
            {/* Notch */}
            <div className="mx-auto mb-5 h-5 w-24 rounded-full bg-[#1a1a1f]" />

            {/* Speakeasy Masthead */}
            <div className="text-center">
              <div className="flex items-center justify-center gap-3 text-[10px] tracking-[0.28em] text-[#e2b86b] uppercase">
                <span className="h-px w-7 bg-[#e2b86b]/50" />
                <span>THE</span>
                <span className="h-px w-7 bg-[#e2b86b]/50" />
              </div>
              <div className="mt-0.5 font-display text-3xl font-bold tracking-[0.14em] text-[#e2b86b] uppercase">
                SPEAKEASY
              </div>
              <div className="mt-3 text-[11px] font-semibold tracking-[0.22em] text-[#f4efe6] uppercase">
                {menu.bar.subtitle || "TONIGHT'S MENU"}
              </div>
              <div className="mt-1 text-[11px] text-[#9b9186]">{activeBar.name}</div>
            </div>

            {/* Menu List */}
            <div className="mt-5 divide-y divide-[#e2b86b]/15">
              {mobilePreviewItems.map((item) => {
                const matchedCocktail = cocktails.find(
                  (c) => c.slug === item.slug || c.name === item.name
                );
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => {
                      if (matchedCocktail) onSelectCocktail(matchedCocktail);
                    }}
                    className="group flex w-full items-start gap-3 py-3.5 text-left transition hover:bg-white/[0.02]"
                  >
                    <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#e2b86b]/25 bg-[#171512] text-[#e2b86b]">
                      <Martini className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-lg font-semibold text-[#f4efe6] group-hover:text-[#f3d79e]">
                          {item.name}
                        </span>
                        {item.price?.formatted_price && (
                          <span className="text-xs font-medium text-[#e2b86b]">
                            {item.price.formatted_price}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#b5aba0]">
                          {item.description}
                        </p>
                      )}
                      {item.tags && item.tags.length > 0 && (
                        <div className="mt-1.5 inline-flex rounded-full border border-[#e2b86b]/20 bg-[#191713] px-2 py-0.5 text-[10px] text-[#d9c195]">
                          {item.tags.join(' · ')}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="mt-4 w-full rounded-xl border border-[#e2b86b]/35 bg-[#e2b86b]/10 py-2 text-xs font-medium text-[#f3d79e] transition hover:bg-[#e2b86b]/20"
            >
              Open Full Guest Menu View
            </button>
          </div>
        </div>
      </aside>

      <ShelfScanConfirmModal
        open={scanner.modalOpen}
        photoPreviewUrl={scanner.photoPreviewUrl}
        scanning={scanner.scanning}
        saving={scanner.saving}
        error={scanner.scanError}
        result={scanner.scanResult}
        barName={activeBar.name}
        onClose={scanner.handleClose}
        onConfirm={scanner.handleConfirm}
      />
    </div>
  );
}
