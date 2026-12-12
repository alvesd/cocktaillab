import { useState } from 'react';
import { Check, Copy, Martini, Printer, Share2 } from 'lucide-react';
import { useBar } from '../context/BarContext';
import type { Cocktail } from '../types/barAssistant';

interface GuestMenuViewProps {
  onSelectCocktail: (cocktail: Cocktail) => void;
}

export function GuestMenuView({ onSelectCocktail }: GuestMenuViewProps) {
  const { menu, activeBar, cocktails } = useBar();
  const [copied, setCopied] = useState(false);

  const shareUrl = `${window.location.origin}/menu/${activeBar.slug}`;

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Action Bar */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5 print:hidden">
        <div className="text-xs text-[#b5aba0]">
          Public Guest Menu powered by{' '}
          <code className="text-[#f3d79e]">/api/public/bars/{activeBar.slug}/menu</code>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e2b86b]/35 bg-[#e2b86b]/12 px-3 py-1.5 text-xs font-medium text-[#f3d79e] hover:bg-[#e2b86b]/20"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Link Copied' : 'Copy Menu Link'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#151519] px-3 py-1.5 text-xs font-medium text-[#d8d0c5] hover:bg-white/5"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Menu
          </button>
        </div>
      </div>

      {/* Speakeasy Printed Menu Sheet */}
      <article className="glass-card relative overflow-hidden rounded-3xl border border-[#e2b86b]/30 px-6 py-10 sm:px-12 sm:py-14">
        {/* Corner Art Accent Lines */}
        <div className="pointer-events-none absolute inset-4 rounded-2xl border border-[#e2b86b]/15" />

        {/* Masthead */}
        <header className="relative text-center">
          <div className="flex items-center justify-center gap-4 text-xs tracking-[0.34em] text-[#e2b86b] uppercase">
            <span className="h-px w-12 bg-[#e2b86b]/50" />
            <span>THE</span>
            <span className="h-px w-12 bg-[#e2b86b]/50" />
          </div>
          <h1 className="mt-1 font-display text-5xl font-bold tracking-[0.14em] text-[#e2b86b] uppercase sm:text-6xl">
            SPEAKEASY
          </h1>
          <div className="mt-4 text-xs font-semibold tracking-[0.28em] text-[#f4efe6] uppercase">
            {menu.bar.subtitle || "TONIGHT'S MENU"} · {activeBar.name}
          </div>
          {menu.bar.description && (
            <p className="mx-auto mt-3 max-w-lg text-xs leading-relaxed text-[#b5aba0]">
              {menu.bar.description}
            </p>
          )}
        </header>

        {/* Menu Sections */}
        <div className="relative mt-12 space-y-10">
          {menu.categories.map((category) => (
            <section key={category.name}>
              <div className="mb-5 flex items-center gap-4">
                <h2 className="font-display text-2xl font-semibold tracking-wide text-[#f3d79e]">
                  {category.name}
                </h2>
                <span className="h-px flex-1 bg-gradient-to-r from-[#e2b86b]/35 to-transparent" />
                {category.subtitle && (
                  <span className="hidden text-xs italic text-[#9b9186] sm:inline">
                    {category.subtitle}
                  </span>
                )}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                {category.items.map((item) => {
                  const matched = cocktails.find(
                    (c) => c.slug === item.slug || c.name === item.name
                  );
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => {
                        if (matched) onSelectCocktail(matched);
                      }}
                      className="group flex items-start gap-3.5 rounded-2xl border border-[#e2b86b]/12 bg-[#141418]/75 p-4 text-left transition hover:border-[#e2b86b]/45 hover:bg-[#191713]"
                    >
                      <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#e2b86b]/25 bg-[#1a1712] text-[#e2b86b]">
                        <Martini className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-2xl font-semibold text-[#f4efe6] group-hover:text-[#f3d79e]">
                            {item.name}
                          </h3>
                          {item.price?.formatted_price && (
                            <span className="font-display text-lg font-semibold text-[#e2b86b]">
                              {item.price.formatted_price}
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-1 text-xs leading-relaxed text-[#b5aba0]">
                            {item.description}
                          </p>
                        )}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {item.tags && item.tags.length > 0 && (
                            <span className="rounded-full border border-[#e2b86b]/20 bg-[#191713] px-2.5 py-0.5 text-[10px] text-[#d9c195]">
                              {item.tags.join(' · ')}
                            </span>
                          )}
                          {item.abv && (
                            <span className="text-[10px] text-[#9b9186]">{item.abv}% ABV</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <footer className="relative mt-12 border-t border-[#e2b86b]/15 pt-6 text-center text-[11px] text-[#9b9186]">
          <span className="inline-flex items-center gap-1.5">
            <Share2 className="h-3 w-3 text-[#e2b86b]" />
            Curated in CocktailLab · Powered by Bar Assistant API
          </span>
        </footer>
      </article>
    </div>
  );
}
