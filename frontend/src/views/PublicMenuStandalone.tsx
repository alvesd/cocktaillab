import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  Flame,
  GlassWater,
  Martini,
  Search,
  Sparkles,
} from 'lucide-react';
import { ModalDialog } from '../components/ModalDialog';
import { formatAmount } from '../data/demoData';
import type { MenuPublic, UnitSystem } from '../types/barAssistant';

interface PublicBarSummary {
  slug: string;
  name: string;
  subtitle: string | null;
  description: string | null;
}

interface PublicCocktailDetail {
  slug: string;
  name: string;
  instructions: string;
  garnish: string | null;
  description: string | null;
  source: string | null;
  abv: number | null;
  volume_ml: number | null;
  glass: string | null;
  method: string | null;
  author: string | null;
  year: number | null;
  tags: string[];
  images: Array<{ url: string; copyright?: string | null }>;
  ingredients: Array<{
    name: string;
    amount: number;
    amount_max?: number | null;
    units: string;
    optional: boolean;
    note: string | null;
    substitutes?: Array<{ name: string; amount: number | null; units: string | null }>;
  }>;
}

function toSameOriginPath(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, window.location.origin);
    if (
      parsed.pathname.startsWith('/api/images/') ||
      parsed.pathname.startsWith('/uploads/') ||
      parsed.pathname.startsWith('/catalog/') ||
      parsed.pathname.startsWith('/storage/')
    ) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return url;
  } catch {
    return url;
  }
}

function getInitialBarSlug(): string {
  const params = new URLSearchParams(window.location.search);
  const queryBar = params.get('bar');
  if (queryBar) return queryBar;

  const pathMatch = window.location.pathname.match(/^\/menu\/([^/?#]+)/);
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);

  return import.meta.env.VITE_PUBLIC_BAR_SLUG || 'baralvesus';
}

export function PublicMenuStandalone() {
  const [availableBars, setAvailableBars] = useState<PublicBarSummary[]>([]);
  const [selectedBarSlug, setSelectedBarSlug] = useState<string>(() => getInitialBarSlug());
  const [barDropdownOpen, setBarDropdownOpen] = useState(false);

  const [menu, setMenu] = useState<MenuPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');

  // Cocktail detail modal state
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [fallbackPreview, setFallbackPreview] = useState<{
    name: string;
    description: string | null;
    image: string | null;
  } | null>(null);
  const [cocktailDetail, setCocktailDetail] = useState<PublicCocktailDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [unit, setUnit] = useState<UnitSystem>('oz');
  const [scale, setScale] = useState<number>(1);

  // Discover all public / menu-enabled bars (IDs 1..10)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const probes = Array.from({ length: 10 }, (_, idx) => idx + 1).map(async (id) => {
        try {
          const res = await fetch(`/api/public/bars/${id}`, {
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) return null;
          const json = await res.json();
          const bar = json?.data ?? json;
          if (!bar?.slug || !bar?.name || bar.is_menu_enabled === false) return null;
          return {
            slug: String(bar.slug),
            name: String(bar.name),
            subtitle: bar.subtitle ?? null,
            description: bar.description ?? null,
          } as PublicBarSummary;
        } catch {
          return null;
        }
      });

      const found = (await Promise.all(probes)).filter(
        (b): b is PublicBarSummary => b !== null
      );

      if (!cancelled && found.length > 0) {
        setAvailableBars(found);
        if (!found.some((b) => b.slug === selectedBarSlug)) {
          setSelectedBarSlug(found[0].slug);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load menu whenever selectedBarSlug changes
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        setActiveCategory('All');
        const res = await fetch(
          `/api/public/bars/${encodeURIComponent(selectedBarSlug)}/menu`,
          { headers: { Accept: 'application/json' } }
        );
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error(`Public menu for "${selectedBarSlug}" is not enabled yet.`);
          }
          throw new Error(`Unable to load menu for "${selectedBarSlug}" (${res.status})`);
        }
        const json = await res.json();
        const data = (json?.data ?? json) as MenuPublic;
        if (!cancelled) {
          setMenu(data);
          if (data?.bar?.name) {
            document.title = `${data.bar.name} — Tonight's Menu`;
          }
          setAvailableBars((prev) => {
            if (prev.some((b) => b.slug === data.bar.slug)) return prev;
            return [
              ...prev,
              {
                slug: data.bar.slug,
                name: data.bar.name,
                subtitle: data.bar.subtitle,
                description: data.bar.description,
              },
            ];
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load tonight’s menu.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedBarSlug]);

  // Fetch full public cocktail details (ingredients, instructions, notes, ABV, glassware)
  useEffect(() => {
    if (!selectedSlug) {
      setCocktailDetail(null);
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    setScale(1);

    (async () => {
      try {
        const res = await fetch(
          `/api/public/bars/${encodeURIComponent(selectedBarSlug)}/cocktails/${encodeURIComponent(selectedSlug)}`,
          { headers: { Accept: 'application/json' } }
        );
        if (!res.ok) {
          setCocktailDetail(null);
          return;
        }
        const json = await res.json();
        const data = (json?.data ?? json) as PublicCocktailDetail;
        if (!cancelled) setCocktailDetail(data);
      } catch {
        if (!cancelled) setCocktailDetail(null);
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedSlug, selectedBarSlug]);

  const handleSelectBar = (slug: string) => {
    setSelectedBarSlug(slug);
    setBarDropdownOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set('bar', slug);
    window.history.replaceState({}, '', url.toString());
  };

  const categories = useMemo(() => menu?.categories ?? [], [menu]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories
      .filter((cat) => activeCategory === 'All' || cat.name === activeCategory)
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          if (!q) return true;
          return (
            item.name.toLowerCase().includes(q) ||
            (item.description ?? '').toLowerCase().includes(q)
          );
        }),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, activeCategory, search]);

  const detailImageUrl =
    toSameOriginPath(cocktailDetail?.images?.[0]?.url) || fallbackPreview?.image || null;

  return (
    <div className="min-h-dvh px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <article className="glass-card relative overflow-hidden rounded-3xl border border-[#e2b86b]/30 px-5 py-10 sm:px-12 sm:py-14">
          <div className="pointer-events-none absolute inset-3.5 rounded-2xl border border-[#e2b86b]/15 sm:inset-5" />

          {/* Speakeasy Masthead + Bar Selector */}
          <header className="relative text-center">
            <div className="flex items-center justify-center gap-4 text-[11px] tracking-[0.34em] text-[#e2b86b] uppercase">
              <span className="h-px w-10 bg-[#e2b86b]/50" />
              <span>THE SPEAKEASY</span>
              <span className="h-px w-10 bg-[#e2b86b]/50" />
            </div>

            <h1 className="mt-2 font-display text-5xl font-bold tracking-[0.12em] text-[#e2b86b] uppercase sm:text-6xl">
              {menu?.bar.name || 'Gramercy'}
            </h1>

            <div className="mt-3 text-xs font-semibold tracking-[0.28em] text-[#f4efe6] uppercase">
              {menu?.bar.subtitle || "TONIGHT'S COCKTAIL MENU"}
            </div>

            {/* Bar Selector */}
            <div className="relative mt-4 inline-block">
              <button
                type="button"
                onClick={() => setBarDropdownOpen((v) => !v)}
                aria-expanded={barDropdownOpen}
                className="inline-flex items-center gap-2 rounded-full border border-[#e2b86b]/30 bg-[#151519]/90 px-4 py-1.5 text-xs font-medium text-[#f3d79e] transition hover:border-[#e2b86b]/60"
              >
                <Martini className="h-3.5 w-3.5 text-[#e2b86b]" />
                <span>Bar: {menu?.bar.name || selectedBarSlug}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#e2b86b]" />
              </button>

              {barDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setBarDropdownOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="glass-card absolute left-1/2 z-50 mt-2 w-60 -translate-x-1/2 rounded-xl p-1.5 text-left shadow-2xl">
                    <div className="px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#b5aba0] uppercase">
                      Select Bar ({availableBars.length || 1})
                    </div>
                    <div className="space-y-0.5">
                      {(availableBars.length > 0
                        ? availableBars
                        : [
                            {
                              slug: selectedBarSlug,
                              name: menu?.bar.name || selectedBarSlug,
                              subtitle: menu?.bar.subtitle ?? null,
                              description: null,
                            },
                          ]
                      ).map((bar) => {
                        const isActive = bar.slug === selectedBarSlug;
                        return (
                          <button
                            key={bar.slug}
                            type="button"
                            onClick={() => handleSelectBar(bar.slug)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                              isActive
                                ? 'bg-[#e2b86b]/18 text-[#f3d79e]'
                                : 'text-[#d8d0c5] hover:bg-white/5'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium">{bar.name}</div>
                              {bar.subtitle && (
                                <div className="truncate text-[11px] text-[#9b9186]">
                                  {bar.subtitle}
                                </div>
                              )}
                            </div>
                            {isActive && (
                              <span className="ml-2 h-2 w-2 shrink-0 rounded-full bg-[#e2b86b]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            {menu?.bar.description && (
              <p className="mx-auto mt-3 max-w-lg text-xs leading-relaxed text-[#b5aba0]">
                {menu.bar.description}
              </p>
            )}
          </header>

          {/* Search & Category Pills */}
          {!loading && !error && categories.length > 0 && (
            <div className="relative mt-8 space-y-4">
              <div className="relative mx-auto max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9b9186]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search cocktails or ingredients..."
                  aria-label="Search menu"
                  className="w-full rounded-xl border border-[#e2b86b]/25 bg-[#121215]/90 py-2.5 pr-4 pl-10 text-xs text-[#f4efe6] placeholder-[#8b8177] focus:border-[#e2b86b] focus:outline-none"
                />
              </div>

              {categories.length > 1 && (
                <div className="flex flex-wrap justify-center gap-2">
                  {['All', ...categories.map((c) => c.name)].map((catName) => (
                    <button
                      key={catName}
                      type="button"
                      onClick={() => setActiveCategory(catName)}
                      className={`rounded-full border px-3.5 py-1 text-xs font-medium transition ${
                        activeCategory === catName
                          ? 'border-[#e2b86b] bg-[#e2b86b] text-[#12100c]'
                          : 'border-[#e2b86b]/20 bg-[#151519] text-[#b5aba0] hover:border-[#e2b86b]/45 hover:text-[#f4efe6]'
                      }`}
                    >
                      {catName}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* States */}
          {loading && (
            <div className="relative py-16 text-center text-sm text-[#b5aba0]">
              Preparing tonight&apos;s menu…
            </div>
          )}

          {error && (
            <div className="relative my-10 rounded-2xl border border-amber-500/35 bg-amber-950/30 p-6 text-center text-sm text-amber-200">
              {error}
            </div>
          )}

          {/* Menu Sections */}
          {!loading && !error && (
            <div className="relative mt-10 space-y-10">
              {filteredCategories.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#9b9186]">
                  No cocktails match your search.
                </p>
              ) : (
                filteredCategories.map((category) => (
                  <section key={category.name}>
                    <div className="mb-5 flex items-center gap-4">
                      <h2 className="font-display text-2xl font-semibold tracking-wide text-[#f3d79e]">
                        {category.name}
                      </h2>
                      <span className="h-px flex-1 bg-gradient-to-r from-[#e2b86b]/35 to-transparent" />
                      <span className="text-[11px] text-[#9b9186]">
                        {category.items.length} pours
                      </span>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {category.items.map((item) => {
                        const imgSrc = toSameOriginPath(item.image);
                        return (
                          <button
                            key={`${category.name}-${item.name}-${item.sort}`}
                            type="button"
                            onClick={() => {
                              setFallbackPreview({
                                name: item.name,
                                description: item.description,
                                image: imgSrc,
                              });
                              setSelectedSlug(item.slug || item.public_id || item.name);
                            }}
                            className="group flex items-center gap-3.5 rounded-2xl border border-[#e2b86b]/14 bg-[#141418]/80 p-3.5 text-left transition hover:border-[#e2b86b]/45 hover:bg-[#191713]"
                          >
                            {imgSrc ? (
                              <img
                                src={imgSrc}
                                alt={item.name}
                                loading="lazy"
                                className="h-16 w-16 shrink-0 rounded-xl border border-[#e2b86b]/20 object-cover"
                              />
                            ) : (
                              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#e2b86b]/25 bg-[#1a1712] text-[#e2b86b]">
                                <Martini className="h-6 w-6" />
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <h3 className="font-display text-2xl font-semibold leading-tight text-[#f4efe6] group-hover:text-[#f3d79e]">
                                {item.name}
                              </h3>
                              {item.description && (
                                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#b5aba0]">
                                  {item.description}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          )}

          <footer className="relative mt-12 border-t border-[#e2b86b]/15 pt-6 text-center text-[11px] text-[#9b9186]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 text-[#e2b86b]" />
              Tap any cocktail for full ingredients, tasting notes &amp; preparation ·{' '}
              {menu?.bar.name || 'CocktailLab'}
            </span>
          </footer>
        </article>
      </div>

      {/* Full Public Cocktail Detail Modal (Ingredients, Notes, Preparation, Units) */}
      <ModalDialog
        open={Boolean(selectedSlug)}
        onClose={() => {
          setSelectedSlug(null);
          setFallbackPreview(null);
        }}
        title={cocktailDetail?.name || fallbackPreview?.name || 'Cocktail'}
        subtitle={
          [
            cocktailDetail?.author,
            cocktailDetail?.year ? `Est. ${cocktailDetail.year}` : null,
            menu?.bar.name,
          ]
            .filter(Boolean)
            .join(' · ') || undefined
        }
        maxWidthClass="max-w-4xl"
      >
        <div className="grid gap-6 md:grid-cols-12">
          {/* Left column: Photo + Specs + Tags */}
          <div className="space-y-4 md:col-span-5">
            {detailImageUrl && (
              <div className="relative overflow-hidden rounded-xl border border-[#e2b86b]/20">
                <img
                  src={detailImageUrl}
                  alt={cocktailDetail?.name || fallbackPreview?.name || 'Cocktail'}
                  className="h-64 w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {cocktailDetail?.glass && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#e2b86b]/30 bg-black/60 px-2.5 py-0.5 text-[11px] text-[#f3d79e]">
                        <GlassWater className="h-3 w-3" />
                        {cocktailDetail.glass}
                      </span>
                    )}
                    {cocktailDetail?.method && (
                      <span className="rounded-full border border-white/15 bg-black/60 px-2.5 py-0.5 text-[11px] text-[#f4efe6]">
                        {cocktailDetail.method}
                      </span>
                    )}
                    {cocktailDetail?.abv !== null && cocktailDetail?.abv !== undefined && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#e2b86b]/30 bg-black/60 px-2.5 py-0.5 text-[11px] text-[#e2b86b]">
                        <Flame className="h-3 w-3" />
                        {cocktailDetail.abv}% ABV
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {cocktailDetail && (
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-3 text-center">
                  <div className="text-[10px] tracking-wider text-[#b5aba0] uppercase">Strength</div>
                  <div className="mt-0.5 font-display text-xl font-semibold text-[#e2b86b]">
                    {cocktailDetail.abv !== null ? `${cocktailDetail.abv}% ABV` : '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-3 text-center">
                  <div className="text-[10px] tracking-wider text-[#b5aba0] uppercase">Volume</div>
                  <div className="mt-0.5 font-display text-xl font-semibold text-[#f4efe6]">
                    {cocktailDetail.volume_ml ? `${Math.round(cocktailDetail.volume_ml * scale)} ml` : '—'}
                  </div>
                </div>
              </div>
            )}

            {cocktailDetail?.tags && cocktailDetail.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {cocktailDetail.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#e2b86b]/25 bg-[#191713] px-2.5 py-0.5 text-[11px] text-[#d9c195]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Right column: Notes, Ingredients, Preparation */}
          <div className="space-y-5 md:col-span-7">
            {detailLoading ? (
              <div className="py-10 text-center text-sm text-[#b5aba0]">
                Loading full recipe &amp; tasting notes…
              </div>
            ) : cocktailDetail ? (
              <>
                {/* Cocktail Notes / Description */}
                {cocktailDetail.description && (
                  <div>
                    <h2 className="mb-1.5 text-xs font-semibold tracking-[0.14em] text-[#e2b86b] uppercase">
                      Tasting Notes &amp; Story
                    </h2>
                    <p className="text-sm leading-relaxed text-[#d8d0c5]">
                      {cocktailDetail.description}
                    </p>
                  </div>
                )}

                {/* Ingredients + Unit / Scale Controls */}
                <div>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold tracking-[0.14em] text-[#e2b86b] uppercase">
                      Ingredients
                    </h2>
                    <div className="flex items-center gap-2">
                      <div className="flex rounded-lg border border-[#e2b86b]/20 bg-[#0e0e10] p-0.5 text-[11px]">
                        {[1, 2, 4].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setScale(s)}
                            className={`rounded-md px-2 py-0.5 font-semibold transition ${
                              scale === s
                                ? 'bg-[#e2b86b] text-[#12100c]'
                                : 'text-[#b5aba0] hover:text-white'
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
                              unit === u
                                ? 'bg-[#e2b86b] text-[#12100c]'
                                : 'text-[#b5aba0] hover:text-white'
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <ul className="divide-y divide-[#e2b86b]/10 rounded-xl border border-[#e2b86b]/15 bg-[#151519]">
                    {cocktailDetail.ingredients.map((ing, idx) => (
                      <li
                        key={`${ing.name}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                      >
                        <div>
                          <span className="font-medium text-[#f4efe6]">{ing.name}</span>
                          {ing.optional && (
                            <span className="ml-2 rounded-full border border-white/15 px-1.5 py-0.5 text-[10px] text-[#b5aba0]">
                              optional
                            </span>
                          )}
                          {ing.note && (
                            <span className="ml-2 text-xs text-[#b5aba0]">({ing.note})</span>
                          )}
                          {ing.substitutes && ing.substitutes.length > 0 && (
                            <div className="mt-0.5 text-[11px] text-[#9b9186]">
                              or {ing.substitutes.map((s) => s.name).join(', ')}
                            </div>
                          )}
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#f3d79e]">
                          {formatAmount(ing.amount, ing.units, unit, scale)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Preparation Instructions */}
                {cocktailDetail.instructions && (
                  <div>
                    <h2 className="mb-2 text-xs font-semibold tracking-[0.14em] text-[#e2b86b] uppercase">
                      Preparation
                    </h2>
                    <div className="whitespace-pre-line rounded-xl border border-[#e2b86b]/15 bg-[#151519] p-4 text-sm leading-relaxed text-[#dfd7cc]">
                      {cocktailDetail.instructions}
                    </div>
                  </div>
                )}

                {cocktailDetail.garnish && (
                  <p className="text-xs text-[#b5aba0]">
                    <span className="font-semibold text-[#e2b86b]">Garnish:</span>{' '}
                    {cocktailDetail.garnish}
                  </p>
                )}
              </>
            ) : (
              fallbackPreview?.description && (
                <p className="text-sm leading-relaxed text-[#d8d0c5]">
                  {fallbackPreview.description}
                </p>
              )
            )}
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
