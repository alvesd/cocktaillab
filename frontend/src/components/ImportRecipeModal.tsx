import { useState } from 'react';
import { Globe, Sparkles } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useBar } from '../context/BarContext';
import type { Cocktail } from '../types/barAssistant';

interface ImportRecipeModalProps {
  open: boolean;
  onClose: () => void;
  onImported?: (cocktail: Cocktail) => void;
}

export function ImportRecipeModal({ open, onClose, onImported }: ImportRecipeModalProps) {
  const { importRecipeFromUrl, importRecipeFromText } = useBar();
  const [tab, setTab] = useState<'url' | 'ai'>('url');
  const [url, setUrl] = useState('');
  const [recipeText, setRecipeText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const imported =
        tab === 'url'
          ? await importRecipeFromUrl(url.trim())
          : await importRecipeFromText(recipeText.trim());
      setUrl('');
      setRecipeText('');
      onImported?.(imported);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import recipe');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Import or Generate Recipe"
      subtitle="Scrape any cocktail URL (/api/import/scrape) or parse freeform text with AI (/api/generate/cocktail-recipe-from-text)"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#e2b86b]/20 bg-[#151519] p-1">
          <button
            type="button"
            onClick={() => setTab('url')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'url' ? 'bg-[#e2b86b] text-[#12100c]' : 'text-[#b5aba0] hover:text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Scrape from URL
          </button>
          <button
            type="button"
            onClick={() => setTab('ai')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'ai' ? 'bg-[#e2b86b] text-[#12100c]' : 'text-[#b5aba0] hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Text-to-Recipe
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === 'url' ? (
            <div>
              <label htmlFor="imp-url" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
                Recipe Website URL
              </label>
              <input
                id="imp-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.diffordsguide.com/cocktails/recipe/..."
                className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2.5 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-[#9b9186]">
                Supports Difford&apos;s Guide, Punch, Liquor.com, Imbibe, and JSON-LD recipe sites.
              </p>
            </div>
          ) : (
            <div>
              <label htmlFor="imp-text" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
                Paste Recipe Notes or Bar Menu Description
              </label>
              <textarea
                id="imp-text"
                rows={5}
                required
                value={recipeText}
                onChange={(e) => setRecipeText(e.target.value)}
                placeholder={'Smoked Maple Revolver\n2 oz rye whiskey, 0.5 oz coffee liqueur, 0.25 oz maple syrup, 2 dashes orange bitters. Stir over clear ice and flame orange peel.'}
                className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2.5 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-[#d8d0c5] hover:bg-white/5"
            >
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-gold rounded-xl px-4 py-2 text-xs">
              {busy
                ? tab === 'url'
                  ? 'Scraping…'
                  : 'Generating…'
                : tab === 'url'
                  ? 'Scrape & Import'
                  : 'Parse & Save Recipe'}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
