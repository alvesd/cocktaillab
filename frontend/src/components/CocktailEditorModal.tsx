import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useBar } from '../context/BarContext';
import type { Cocktail } from '../types/barAssistant';

interface CocktailEditorModalProps {
  open: boolean;
  editingCocktail: Cocktail | null;
  onClose: () => void;
  onSaved?: (cocktail: Cocktail) => void;
}

interface IngredientRow {
  ingredient_id: number;
  amount: string;
  units: string;
  note: string;
}

export function CocktailEditorModal({
  open,
  editingCocktail,
  onClose,
  onSaved,
}: CocktailEditorModalProps) {
  const { ingredients, createCocktail, updateCocktail } = useBar();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [garnish, setGarnish] = useState('');
  const [glassName, setGlassName] = useState('Coupe');
  const [methodName, setMethodName] = useState('Shaken');
  const [abv, setAbv] = useState('22');
  const [tagsText, setTagsText] = useState('House Original, Spirit-Forward');
  const [originBar, setOriginBar] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [rows, setRows] = useState<IngredientRow[]>([
    { ingredient_id: ingredients[0]?.id ?? 1, amount: '60', units: 'ml', note: '' },
    { ingredient_id: ingredients[19]?.id ?? 20, amount: '22.5', units: 'ml', note: '' },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The list keeps growing while later pages load. Only its first arrival may reset the form,
  // otherwise each page would erase what the user has typed.
  const hasIngredients = ingredients.length > 0;

  useEffect(() => {
    if (!open) return;
    if (editingCocktail) {
      setName(editingCocktail.name);
      setDescription(editingCocktail.description ?? '');
      setInstructions(editingCocktail.instructions);
      setGarnish(editingCocktail.garnish ?? '');
      setGlassName(editingCocktail.glass?.name ?? 'Coupe');
      setMethodName(editingCocktail.method?.name ?? 'Shaken');
      setAbv(editingCocktail.abv !== null ? String(editingCocktail.abv) : '22');
      setTagsText((editingCocktail.tags ?? []).map((t) => t.name).join(', '));
      setOriginBar(editingCocktail.origin_bar ?? '');
      setImageUrl(editingCocktail.images?.[0]?.url ?? '');
      setRows(
        (editingCocktail.ingredients ?? []).length > 0
          ? (editingCocktail.ingredients ?? []).map((ci) => ({
              ingredient_id: ci.ingredient.id,
              amount: String(ci.amount),
              units: ci.units,
              note: ci.note ?? '',
            }))
          : [{ ingredient_id: ingredients[0]?.id ?? 1, amount: '60', units: 'ml', note: '' }]
      );
    } else {
      setName('');
      setDescription('');
      setInstructions('1. Combine all ingredients over ice.\n2. Stir or shake until well-chilled.\n3. Strain into a chilled glass.');
      setGarnish('');
      setGlassName('Coupe');
      setMethodName('Shaken');
      setAbv('22');
      setTagsText('House Original');
      setOriginBar('');
      setImageUrl('');
      setRows([
        { ingredient_id: ingredients[0]?.id ?? 1, amount: '60', units: 'ml', note: '' },
        { ingredient_id: ingredients[11]?.id ?? 12, amount: '30', units: 'ml', note: '' },
      ]);
    }
    setError(null);
  }, [open, editingCocktail, hasIngredients]);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { ingredient_id: ingredients[0]?.id ?? 1, amount: '15', units: 'ml', note: '' },
    ]);
  };

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateRow = (index: number, patch: Partial<IngredientRow>) => {
    setRows((prev) => prev.map((r, idx) => (idx === index ? { ...r, ...patch } : r)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !instructions.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        instructions: instructions.trim(),
        garnish: garnish.trim() || undefined,
        glass_name: glassName,
        method_name: methodName,
        abv: Number(abv) || 20,
        origin_bar: originBar.trim() || undefined,
        image_url: imageUrl.trim() || undefined,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        ingredients: rows
          .filter((r) => Number(r.amount) > 0)
          .map((r) => ({
            ingredient_id: r.ingredient_id,
            amount: Number(r.amount),
            units: r.units,
            note: r.note.trim() || undefined,
          })),
      };

      const saved = editingCocktail
        ? await updateCocktail(editingCocktail.id, payload)
        : await createCocktail(payload);

      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save cocktail');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingCocktail ? `Edit ${editingCocktail.name}` : 'Craft New Cocktail'}
      subtitle="Saves directly to your Bar Assistant recipe library"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="c-name" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Cocktail Name *
            </label>
            <input
              id="c-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Midnight Revolver"
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="c-desc" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Tasting Description
            </label>
            <input
              id="c-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A smoky, spirit-forward riff with roasted espresso and orange bitters..."
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="c-glass" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Glassware
            </label>
            <select
              id="c-glass"
              value={glassName}
              onChange={(e) => setGlassName(e.target.value)}
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            >
              {['Coupe', 'Double Rocks', 'Nick & Nora', 'Highball', 'Martini', 'Flute'].map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="c-method" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Method
            </label>
            <select
              id="c-method"
              value={methodName}
              onChange={(e) => setMethodName(e.target.value)}
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            >
              {['Shaken', 'Stirred', 'Stirred & Smoked', 'Built', 'Whip-Shaken'].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="c-garnish" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Garnish
            </label>
            <input
              id="c-garnish"
              type="text"
              value={garnish}
              onChange={(e) => setGarnish(e.target.value)}
              placeholder="Flamed orange peel"
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="c-abv" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Estimated ABV (%)
            </label>
            <input
              id="c-abv"
              type="number"
              step="0.1"
              min="0"
              max="80"
              value={abv}
              onChange={(e) => setAbv(e.target.value)}
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>
        </div>

        {/* Ingredients Builder */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-[#e2b86b] uppercase">
              Ingredients
            </span>
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1 rounded-lg border border-[#e2b86b]/35 bg-[#e2b86b]/12 px-2.5 py-1 text-[11px] font-medium text-[#f3d79e] hover:bg-[#e2b86b]/20"
            >
              <Plus className="h-3 w-3" />
              Add Ingredient
            </button>
          </div>

          <div className="space-y-2">
            {rows.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-2 rounded-xl border border-[#e2b86b]/15 bg-[#141418] p-2"
              >
                <select
                  aria-label="Ingredient"
                  value={row.ingredient_id}
                  onChange={(e) => updateRow(idx, { ingredient_id: Number(e.target.value) })}
                  className="col-span-6 rounded-lg border border-white/10 bg-[#1a1a1f] px-2.5 py-1.5 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
                >
                  {ingredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name} {ing.in_bar_shelf ? '✓' : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  aria-label="Amount"
                  value={row.amount}
                  onChange={(e) => updateRow(idx, { amount: e.target.value })}
                  className="col-span-2 rounded-lg border border-white/10 bg-[#1a1a1f] px-2 py-1.5 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
                />
                <select
                  aria-label="Units"
                  value={row.units}
                  onChange={(e) => updateRow(idx, { units: e.target.value })}
                  className="col-span-3 rounded-lg border border-white/10 bg-[#1a1a1f] px-2 py-1.5 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
                >
                  <option value="ml">ml</option>
                  <option value="oz">oz</option>
                  <option value="cl">cl</option>
                  <option value="dash">dash</option>
                  <option value="barspoon">barspoon</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  disabled={rows.length <= 1}
                  aria-label="Remove ingredient"
                  className="col-span-1 flex justify-center text-[#9b9186] hover:text-rose-400 disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Instructions */}
        <div>
          <label htmlFor="c-inst" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
            Preparation Instructions *
          </label>
          <textarea
            id="c-inst"
            rows={3}
            required
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
          />
        </div>

        {/* Tags & Optional Image URL */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="c-tags" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Tags (comma-separated)
            </label>
            <input
              id="c-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Smoky, Spirit-Forward, Citrus"
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="c-img" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Photo URL (optional)
            </label>
            <input
              id="c-img"
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>
        </div>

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
          <button type="submit" disabled={saving} className="btn-gold rounded-xl px-5 py-2 text-xs">
            {saving ? 'Saving…' : editingCocktail ? 'Save Changes' : 'Create Cocktail'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
