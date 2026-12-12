import { useState } from 'react';
import { Check, Copy, Martini, Pencil, Plus, Printer, Share2, Trash2 } from 'lucide-react';
import { useBar } from '../context/BarContext';
import type { Cocktail } from '../types/barAssistant';

interface GuestMenuViewProps {
  onSelectCocktail: (cocktail: Cocktail) => void;
}

export function GuestMenuView({ onSelectCocktail }: GuestMenuViewProps) {
  const {
    menu,
    activeBar,
    cocktails,
    addCocktailToMenuCategory,
    removeCocktailFromMenuCategory,
    addMenuCategory,
  } = useBar();
  const [copied, setCopied] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [newSectionSub, setNewSectionSub] = useState('');
  const [priceDraft, setPriceDraft] = useState('16');

  const shareUrl = `${window.location.origin}/menu/${activeBar.slug}`;

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAddSection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectionName.trim()) return;
    addMenuCategory(newSectionName.trim(), newSectionSub.trim() || undefined);
    setNewSectionName('');
    setNewSectionSub('');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Action Bar */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5 print:hidden">
        <div className="text-xs text-[#b5aba0]">
          Public Guest Menu powered by{' '}
          <code className="text-[#f3d79e]">/api/public/bars/{activeBar.slug}/menu</code>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              editMode
                ? 'border-[#e2b86b] bg-[#e2b86b] text-[#12100c]'
                : 'border-[#e2b86b]/35 bg-[#e2b86b]/12 text-[#f3d79e] hover:bg-[#e2b86b]/20'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            {editMode ? 'Done Editing' : 'Customize Menu'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e2b86b]/35 bg-[#e2b86b]/12 px-3 py-1.5 text-xs font-medium text-[#f3d79e] hover:bg-[#e2b86b]/20"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Link Copied' : 'Copy Link'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#151519] px-3 py-1.5 text-xs font-medium text-[#d8d0c5] hover:bg-white/5"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {editMode && (
        <form
          onSubmit={handleAddSection}
          className="glass-card grid gap-3 rounded-2xl p-4 sm:grid-cols-12 print:hidden"
        >
          <input
            type="text"
            required
            value={newSectionName}
            onChange={(e) => setNewSectionName(e.target.value)}
            placeholder="New menu section (e.g., Seasonal Specials)"
            className="rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none sm:col-span-5"
          />
          <input
            type="text"
            value={newSectionSub}
            onChange={(e) => setNewSectionSub(e.target.value)}
            placeholder="Optional subtitle..."
            className="rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none sm:col-span-5"
          />
          <button type="submit" className="btn-gold inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs sm:col-span-2">
            <Plus className="h-3.5 w-3.5" />
            Add Section
          </button>
        </form>
      )}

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
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <h2 className="font-display text-2xl font-semibold tracking-wide text-[#f3d79e]">
                  {category.name}
                </h2>
                <span className="h-px flex-1 bg-gradient-to-r from-[#e2b86b]/35 to-transparent" />
                {category.subtitle && !editMode && (
                  <span className="hidden text-xs italic text-[#9b9186] sm:inline">
                    {category.subtitle}
                  </span>
                )}
                {editMode && (
                  <div className="flex items-center gap-2 print:hidden">
                    <input
                      type="number"
                      min="0"
                      value={priceDraft}
                      onChange={(e) => setPriceDraft(e.target.value)}
                      aria-label="Menu price"
                      className="w-16 rounded-lg border border-[#e2b86b]/25 bg-[#151519] px-2 py-1 text-xs text-[#f4efe6]"
                      title="Price ($)"
                    />
                    <select
                      aria-label={`Add cocktail to ${category.name}`}
                      defaultValue=""
                      onChange={(e) => {
                        const cid = Number(e.target.value);
                        if (cid) {
                          addCocktailToMenuCategory(category.name, cid, Number(priceDraft) || 16);
                          e.target.value = '';
                        }
                      }}
                      className="rounded-lg border border-[#e2b86b]/30 bg-[#151519] px-2.5 py-1 text-xs text-[#f4efe6]"
                    >
                      <option value="">+ Add drink…</option>
                      {cocktails.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                {category.items.map((item) => {
                  const matched = cocktails.find(
                    (c) => c.slug === item.slug || c.name === item.name
                  );
                  return (
                    <div
                      key={item.name}
                      className="group relative flex items-start gap-3.5 rounded-2xl border border-[#e2b86b]/12 bg-[#141418]/75 p-4 text-left transition hover:border-[#e2b86b]/45 hover:bg-[#191713]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (matched) onSelectCocktail(matched);
                        }}
                        className="flex min-w-0 flex-1 items-start gap-3.5 text-left"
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
                      {editMode && (
                        <button
                          type="button"
                          onClick={() => removeCocktailFromMenuCategory(category.name, item.name)}
                          aria-label={`Remove ${item.name} from menu`}
                          className="rounded-lg p-1.5 text-[#9b9186] hover:bg-white/5 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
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
