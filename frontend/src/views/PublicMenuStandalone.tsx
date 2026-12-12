import { useEffect, useMemo, useState } from 'react';
import { Martini, Search, Sparkles, X } from 'lucide-react';
import type { MenuPublic } from '../types/barAssistant';

function toSameOriginPath(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.pathname.startsWith('/api/images/') || parsed.pathname.startsWith('/uploads/')) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return url;
  } catch {
    return url;
  }
}

function getTargetBarSlug(): string {
  const pathMatch = window.location.pathname.match(/^\/menu\/([^/?#]+)/);
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);
  return import.meta.env.VITE_PUBLIC_BAR_SLUG || 'baralvesus';
}

interface SelectedGuestDrink {
  name: string;
  description: string | null;
  image: string | null;
  category: string;
  price?: string | null;
}

export function PublicMenuStandalone() {
  const [menu, setMenu] = useState<MenuPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [selectedDrink, setSelectedDrink] = useState<SelectedGuestDrink | null>(null);

  useEffect(() => {
    const slug = getTargetBarSlug();
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/public/bars/${encodeURIComponent(slug)}/menu`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          throw new Error(`Unable to load menu (${res.status})`);
        }
        const json = await res.json();
        const data = (json?.data ?? json) as MenuPublic;
        if (!cancelled) {
          setMenu(data);
          if (data?.bar?.name) {
            document.title = `${data.bar.name} — Tonight's Menu`;
          }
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
  }, []);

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

  return (
    <div className="min-h-dvh px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <article className="glass-card relative overflow-hidden rounded-3xl border border-[#e2b86b]/30 px-5 py-10 sm:px-12 sm:py-14">
          <div className="pointer-events-none absolute inset-3.5 rounded-2xl border border-[#e2b86b]/15 sm:inset-5" />

          {/* Speakeasy Masthead */}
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
                            onClick={() =>
                              setSelectedDrink({
                                name: item.name,
                                description: item.description,
                                image: imgSrc,
                                category: category.name,
                                price: item.price?.formatted_price ?? null,
                              })
                            }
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
              Crafted to order · {menu?.bar.name || 'CocktailLab'}
            </span>
          </footer>
        </article>
      </div>

      {/* Read-only Guest Drink Lightbox */}
      {selectedDrink && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={() => setSelectedDrink(null)}
        >
          <div
            className="glass-card relative w-full max-w-md overflow-hidden rounded-3xl border border-[#e2b86b]/35"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedDrink(null)}
              aria-label="Close drink details"
              className="absolute top-3 right-3 z-10 rounded-full border border-white/15 bg-black/60 p-2 text-[#f4efe6] backdrop-blur-sm hover:border-[#e2b86b]/60"
            >
              <X className="h-4 w-4" />
            </button>
            {selectedDrink.image && (
              <img
                src={selectedDrink.image}
                alt={selectedDrink.name}
                className="h-64 w-full object-cover"
              />
            )}
            <div className="p-6">
              <div className="text-[11px] font-semibold tracking-[0.2em] text-[#e2b86b] uppercase">
                {selectedDrink.category}
              </div>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#f4efe6]">
                {selectedDrink.name}
              </h2>
              {selectedDrink.description && (
                <p className="mt-3 text-sm leading-relaxed text-[#d8d0c5]">
                  {selectedDrink.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
