import { useMemo, useState } from 'react';
import { Droplets, FlaskConical, Gauge, Sparkles } from 'lucide-react';
import { useBar } from '../context/BarContext';
import { formatAmount } from '../data/demoData';

export function MixologyLabView() {
  const { cocktails, unit, ingredients } = useBar();
  const [selectedCocktailId, setSelectedCocktailId] = useState<number>(cocktails[0]?.id ?? 1);
  const [servings, setServings] = useState<number>(8);
  const [dilutionPct, setDilutionPct] = useState<number>(22);

  const selectedCocktail = useMemo(
    () => cocktails.find((c) => c.id === selectedCocktailId) ?? cocktails[0],
    [cocktails, selectedCocktailId]
  );

  const batchSummary = useMemo(() => {
    if (!selectedCocktail) return { baseMl: 0, waterMl: 0, totalMl: 0, bottles750: 0 };
    const singleBaseMl = (selectedCocktail.ingredients ?? []).reduce((sum, item) => {
      const lower = item.units.toLowerCase();
      if (lower === 'ml') return sum + item.amount;
      if (lower === 'oz') return sum + item.amount * 30;
      if (lower === 'cl') return sum + item.amount * 10;
      return sum + 1;
    }, 0);
    const baseMl = singleBaseMl * servings;
    const waterMl = Math.round(baseMl * (dilutionPct / 100));
    const totalMl = Math.round(baseMl + waterMl);
    return {
      baseMl: Math.round(baseMl),
      waterMl,
      totalMl,
      bottles750: Math.round((totalMl / 750) * 10) / 10,
    };
  }, [selectedCocktail, servings, dilutionPct]);

  // Aggregate bar shelf spirit breakdown
  const shelfDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ing of ingredients) {
      if (!ing.in_bar_shelf) continue;
      const cat = ing.category || 'Other';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [ingredients]);

  const maxCatCount = Math.max(1, ...shelfDistribution.map((d) => d.count));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-semibold text-[#f4efe6]">Mixology Lab</h1>
        <p className="mt-1 text-sm text-[#b5aba0]">
          Batch &amp; dilution calculator for speakeasy hosting, plus live cellar analytics.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Batch & Dilution Calculator */}
        <section className="glass-card rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#e2b86b] uppercase">
            <FlaskConical className="h-4 w-4" />
            Batch &amp; Pre-Dilution Calculator
          </div>
          <p className="mt-1 text-xs text-[#b5aba0]">
            Pre-batch any recipe into a chilled carafe or 750 ml bottle with exact water dilution.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label htmlFor="lab-cocktail" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
                Cocktail Recipe
              </label>
              <select
                id="lab-cocktail"
                value={selectedCocktail?.id ?? ''}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setSelectedCocktailId(nextId);
                  const found = cocktails.find((c) => c.id === nextId);
                  if (found?.method?.dilution_percentage) {
                    setDilutionPct(found.method.dilution_percentage);
                  }
                }}
                className="w-full rounded-xl border border-[#e2b86b]/25 bg-[#151519] px-3.5 py-2.5 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
              >
                {cocktails.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.abv ?? 20}% ABV)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lab-servings" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
                Servings: <span className="text-[#e2b86b]">{servings}</span>
              </label>
              <input
                id="lab-servings"
                type="range"
                min={2}
                max={40}
                value={servings}
                onChange={(e) => setServings(Number(e.target.value))}
                className="w-full accent-[#e2b86b]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="lab-dilution" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
                Pre-Dilution Water: <span className="text-[#e2b86b]">{dilutionPct}%</span> (20% stirred · 25% shaken)
              </label>
              <input
                id="lab-dilution"
                type="range"
                min={0}
                max={35}
                value={dilutionPct}
                onChange={(e) => setDilutionPct(Number(e.target.value))}
                className="w-full accent-[#e2b86b]"
              />
            </div>
          </div>

          {/* Batch KPI Output */}
          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#e2b86b]/18 bg-[#141418] p-3 text-center">
              <div className="text-[10px] tracking-wider text-[#9b9186] uppercase">Total Yield</div>
              <div className="mt-0.5 font-display text-2xl font-semibold text-[#f4efe6]">
                {batchSummary.totalMl} ml
              </div>
            </div>
            <div className="rounded-xl border border-[#e2b86b]/18 bg-[#141418] p-3 text-center">
              <div className="text-[10px] tracking-wider text-[#9b9186] uppercase">Chilled Water</div>
              <div className="mt-0.5 font-display text-2xl font-semibold text-[#e2b86b]">
                {batchSummary.waterMl} ml
              </div>
            </div>
            <div className="rounded-xl border border-[#e2b86b]/18 bg-[#141418] p-3 text-center">
              <div className="text-[10px] tracking-wider text-[#9b9186] uppercase">750ml Bottles</div>
              <div className="mt-0.5 font-display text-2xl font-semibold text-[#f4efe6]">
                {batchSummary.bottles750}×
              </div>
            </div>
          </div>

          {/* Scaled Ingredient Table */}
          {selectedCocktail && (
            <ul className="mt-5 divide-y divide-[#e2b86b]/10 rounded-xl border border-[#e2b86b]/15 bg-[#141418]">
              {(selectedCocktail.ingredients ?? []).map((item) => (
                <li
                  key={`${item.ingredient.id}-${item.sort}`}
                  className="flex items-center justify-between px-4 py-2.5 text-sm"
                >
                  <span className="text-[#f4efe6]">{item.ingredient.name}</span>
                  <span className="font-mono text-xs font-semibold text-[#f3d79e]">
                    {formatAmount(item.amount, item.units, unit, servings)}
                  </span>
                </li>
              ))}
              {batchSummary.waterMl > 0 && (
                <li className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span className="inline-flex items-center gap-1.5 text-sky-300">
                    <Droplets className="h-3.5 w-3.5" />
                    Filtered Chilled Water (Pre-Dilution)
                  </span>
                  <span className="font-mono text-xs font-semibold text-sky-200">
                    {formatAmount(batchSummary.waterMl, 'ml', unit, 1)}
                  </span>
                </li>
              )}
            </ul>
          )}
        </section>

        {/* Cellar Spirit Breakdown */}
        <section className="glass-card rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#e2b86b] uppercase">
            <Gauge className="h-4 w-4" />
            Shelf Spirit Distribution
          </div>
          <p className="mt-1 text-xs text-[#b5aba0]">
            Mirrors <code className="text-[#f3d79e]">/api/bars/{'{id}'}/stats/ingredient-distribution</code>.
          </p>

          <div className="mt-6 space-y-4">
            {shelfDistribution.map((row) => (
              <div key={row.category}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#f4efe6]">{row.category}</span>
                  <span className="text-[#e2b86b]">{row.count} bottles</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#c88d3a] to-[#f3d79e]"
                    style={{ width: `${Math.round((row.count / maxCatCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="gold-banner mt-6 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3d79e]">
              <Sparkles className="h-3.5 w-3.5" />
              Pro Speakeasy Hosting Tip
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#d8d0c5]">
              For stirred spirit-forward batches (Boulevardier, Manhattan, Oaxaca Old Fashioned),
              bottle with 20–22% dilution and keep in the freezer at -6°C for effortless tableside pours.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
