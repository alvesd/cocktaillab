import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  PackageMinus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Wine,
  X,
} from 'lucide-react';
import { CatalogStatusNotice } from '../components/CatalogStatusNotice';
import { useBar } from '../context/BarContext';
import {
  ShelfScanConfirmModal,
  useShelfPhotoScanner,
} from '../components/ShelfScanConfirmModal';

type ShelfFilter = 'all' | 'in_shelf' | 'shopping_list';

export function ShelfView() {
  const {
    ingredients,
    toggleIngredientInShelf,
    toggleIngredientInShoppingList,
    markIngredientAllOut,
    deleteIngredient,
    addCustomBottle,
    scanShelfPhoto,
    confirmScannedBottles,
    activeBar,
  } = useBar();
  const scanFileInputRef = useRef<HTMLInputElement | null>(null);
  const scanner = useShelfPhotoScanner({ scanShelfPhoto, confirmScannedBottles });
  const [tab, setTab] = useState<ShelfFilter>('all');
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showAddBottle, setShowAddBottle] = useState(false);
  const [bottleName, setBottleName] = useState('');
  const [bottleCat, setBottleCat] = useState('Whiskey');
  const [bottleAbv, setBottleAbv] = useState('45');
  const [bottleOrigin, setBottleOrigin] = useState('');

  const handleAddBottle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bottleName.trim()) return;
    await addCustomBottle(
      bottleName.trim(),
      bottleCat,
      Number(bottleAbv) || 40,
      bottleOrigin.trim() || undefined
    );
    setBottleName('');
    setBottleOrigin('');
    setShowAddBottle(false);
  };

  const inShelfCount = ingredients.filter((i) => i.in_bar_shelf).length;
  const shoppingCount = ingredients.filter((i) => i.in_shopping_list).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ingredients.filter((i) => {
      if (tab === 'in_shelf' && !i.in_bar_shelf) return false;
      if (tab === 'shopping_list' && !i.in_shopping_list) return false;
      if (q) {
        const hit =
          i.name.toLowerCase().includes(q) ||
          (i.category ?? '').toLowerCase().includes(q) ||
          (i.origin ?? '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [ingredients, tab, search]);

  const handleCopyShoppingList = async () => {
    const items = ingredients.filter((i) => i.in_shopping_list).map((i) => `• ${i.name}`);
    if (items.length === 0) return;
    await navigator.clipboard.writeText(`${activeBar.name} — Shopping List\n${items.join('\n')}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleMarkAllOut = async (id: number, name: string) => {
    setBusyId(id);
    setActionFeedback(null);
    try {
      await markIngredientAllOut(id);
      setConfirmDeleteId(null);
      setActionFeedback({
        type: 'success',
        text: `Marked ${name} as all out — removed from shelf and added to Shopping List.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : `Failed to mark ${name} as all out.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteIngredient = async (id: number, name: string) => {
    setBusyId(id);
    setActionFeedback(null);
    try {
      await deleteIngredient(id);
      setConfirmDeleteId(null);
      setActionFeedback({
        type: 'success',
        text: `Deleted ${name} from available ingredients.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : `Failed to delete ${name}.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#f4efe6]">My Shelf &amp; Cellar</h1>
          <p className="mt-1 text-sm text-[#b5aba0]">
            Toggle bottles in {activeBar.name} to recalculate makeable cocktails in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9b9186]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bottles, origins, spirits..."
              aria-label="Search ingredients"
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] py-2 pr-3 pl-9 text-xs text-[#f4efe6] placeholder-[#8b8177] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>

          {shoppingCount > 0 && (
            <button
              type="button"
              onClick={() => void handleCopyShoppingList()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e2b86b]/35 bg-[#e2b86b]/12 px-3.5 py-2 text-xs font-medium text-[#f3d79e] hover:bg-[#e2b86b]/20"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied List!' : 'Copy Shopping List'}
            </button>
          )}

          <input
            ref={scanFileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void scanner.handleFileChange(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={scanner.scanning}
            onClick={() => scanFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e2b86b]/35 bg-[#e2b86b]/12 px-3.5 py-2 text-xs font-medium text-[#f3d79e] hover:bg-[#e2b86b]/20 disabled:opacity-60"
          >
            <Camera className="h-3.5 w-3.5" />
            {scanner.scanning ? 'Scanning…' : 'AI Scan Shelf'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddBottle((v) => !v)}
            className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Bottle
          </button>
        </div>
      </div>

      {scanner.addedNames && scanner.addedNames.length > 0 && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          Confirmed &amp; added to {activeBar.name}: <strong>{scanner.addedNames.join(', ')}</strong>
        </div>
      )}

      {actionFeedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
            actionFeedback.type === 'success'
              ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          <span>{actionFeedback.text}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showAddBottle && (
        <form
          onSubmit={handleAddBottle}
          className="glass-card grid gap-3 rounded-2xl p-4 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            value={bottleName}
            onChange={(e) => setBottleName(e.target.value)}
            placeholder="Bottle name (e.g., Blanton's Single Barrel)"
            className="rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none sm:col-span-4"
          />
          <select
            value={bottleCat}
            onChange={(e) => setBottleCat(e.target.value)}
            aria-label="Bottle category"
            className="rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none sm:col-span-2"
          >
            {['Whiskey', 'Gin', 'Agave', 'Rum', 'Amaro & Aperitivo', 'Liqueur', 'Bitters', 'Syrups'].map(
              (c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              )
            )}
          </select>
          <input
            type="number"
            min="0"
            max="95"
            step="0.5"
            value={bottleAbv}
            onChange={(e) => setBottleAbv(e.target.value)}
            placeholder="ABV %"
            aria-label="Bottle ABV"
            className="rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none sm:col-span-2"
          />
          <input
            type="text"
            value={bottleOrigin}
            onChange={(e) => setBottleOrigin(e.target.value)}
            placeholder="Origin (optional)"
            className="rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none sm:col-span-2"
          />
          <button type="submit" className="btn-gold rounded-xl px-4 py-2 text-xs sm:col-span-2">
            Save to Shelf
          </button>
        </form>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
            tab === 'all'
              ? 'border-[#e2b86b] bg-[#e2b86b] text-[#12100c]'
              : 'border-[#e2b86b]/20 bg-[#151519] text-[#b5aba0] hover:text-white'
          }`}
        >
          <Wine className="h-3.5 w-3.5" />
          All Ingredients ({ingredients.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('in_shelf')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
            tab === 'in_shelf'
              ? 'border-[#e2b86b] bg-[#e2b86b] text-[#12100c]'
              : 'border-[#e2b86b]/20 bg-[#151519] text-[#b5aba0] hover:text-white'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          On Shelf ({inShelfCount})
        </button>
        <button
          type="button"
          onClick={() => setTab('shopping_list')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
            tab === 'shopping_list'
              ? 'border-[#e2b86b] bg-[#e2b86b] text-[#12100c]'
              : 'border-[#e2b86b]/20 bg-[#151519] text-[#b5aba0] hover:text-white'
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          Shopping List ({shoppingCount})
        </button>
      </div>

      <CatalogStatusNotice noun="ingredients" />

      {/* Ingredient Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((ing) => (
          <div
            key={ing.id}
            className="glass-card flex flex-col justify-between rounded-2xl p-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                    style={{ backgroundColor: ing.color || '#e2b86b' }}
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-xl font-semibold text-[#f4efe6]">{ing.name}</h2>
                </div>
                <span className="shrink-0 rounded-full border border-white/10 bg-[#141418] px-2 py-0.5 text-[10px] font-semibold text-[#b5aba0]">
                  {ing.strength}% ABV
                </span>
              </div>

              <div className="mt-1 flex items-center gap-2 text-[11px] text-[#9b9186]">
                {ing.category && <span>{ing.category}</span>}
                {ing.category && ing.origin && <span>·</span>}
                {ing.origin && <span>{ing.origin}</span>}
              </div>

              {ing.description && (
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#b5aba0]">
                  {ing.description}
                </p>
              )}
            </div>

            <div className="mt-4 border-t border-[#e2b86b]/12 pt-3">
              {confirmDeleteId === ing.id ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-1.5">
                  <span className="truncate text-xs text-rose-200">Delete &ldquo;{ing.name}&rdquo;?</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === ing.id}
                      onClick={() => void handleDeleteIngredient(ing.id, ing.name)}
                      className="rounded-lg bg-rose-500/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                    >
                      {busyId === ing.id ? 'Deleting…' : 'Delete'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ing.id}
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-white/15 bg-[#151519] px-2.5 py-1 text-[11px] font-medium text-[#b5aba0] hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  {ing.in_bar_shelf ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === ing.id}
                        onClick={() => void toggleIngredientInShelf(ing.id)}
                        title="Remove from shelf"
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        In Shelf
                      </button>

                      <button
                        type="button"
                        disabled={busyId === ing.id}
                        onClick={() => void handleMarkAllOut(ing.id, ing.name)}
                        title="Mark all out — removes from shelf and adds to shopping list"
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/12 px-2.5 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/22 disabled:opacity-60"
                      >
                        <PackageMinus className="h-3.5 w-3.5" />
                        All Out
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={busyId === ing.id}
                        onClick={() => void toggleIngredientInShelf(ing.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e2b86b]/25 bg-[#151519] py-1.5 text-xs font-semibold text-[#d8d0c5] transition hover:border-[#e2b86b]/60 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Add to Shelf
                      </button>

                      <button
                        type="button"
                        disabled={busyId === ing.id}
                        onClick={() => void toggleIngredientInShoppingList(ing.id)}
                        aria-label={ing.in_shopping_list ? 'Remove from shopping list' : 'Add to shopping list'}
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
                          ing.in_shopping_list
                            ? 'border-[#e2b86b]/55 bg-[#e2b86b]/18 text-[#f3d79e]'
                            : 'border-white/12 bg-[#151519] text-[#9b9186] hover:text-[#f4efe6]'
                        }`}
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        {ing.in_shopping_list ? 'Listed' : 'Shop'}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={busyId === ing.id}
                    onClick={() => setConfirmDeleteId(ing.id)}
                    aria-label={`Delete ${ing.name}`}
                    title="Delete ingredient"
                    className="inline-flex items-center justify-center rounded-xl border border-white/12 bg-[#151519] p-1.5 text-[#9b9186] transition hover:border-rose-400/40 hover:bg-rose-500/12 hover:text-rose-300 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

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
