import { useState } from 'react';
import { FolderHeart, Globe, Lock, Plus, Trash2 } from 'lucide-react';
import { useBar } from '../context/BarContext';
import { toSameOriginImageUrl } from '../utils/imageUrl';
import type { Cocktail } from '../types/barAssistant';

interface CollectionsViewProps {
  onSelectCocktail: (cocktail: Cocktail) => void;
}

export function CollectionsView({ onSelectCocktail }: CollectionsViewProps) {
  const { collections, cocktails, createCollection, toggleCocktailInCollection, deleteCollection } =
    useBar();
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [shared, setShared] = useState(true);
  const [activeCollectionId, setActiveCollectionId] = useState<number | null>(
    collections[0]?.id ?? null
  );

  const activeCollection =
    collections.find((c) => c.id === activeCollectionId) ?? collections[0] ?? null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createCollection(name.trim(), desc.trim(), shared);
    setName('');
    setDesc('');
    setShowNew(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#f4efe6]">
            Curated Collections
          </h1>
          <p className="mt-1 text-sm text-[#b5aba0]">
            Group recipes into seasonal flights, tasting menus, or shared bar playlists.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          New Collection
        </button>
      </div>

      {showNew && (
        <form
          onSubmit={handleCreate}
          className="glass-card grid gap-3 rounded-2xl p-4 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Collection name (e.g., Autumn Bourbon Flights)"
            className="rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none sm:col-span-4"
          />
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Short tasting theme description..."
            className="rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none sm:col-span-4"
          />
          <label className="flex items-center gap-2 text-xs text-[#d8d0c5] sm:col-span-2">
            <input
              type="checkbox"
              checked={shared}
              onChange={(e) => setShared(e.target.checked)}
              className="accent-[#e2b86b]"
            />
            Share with bar
          </label>
          <button type="submit" className="btn-gold rounded-xl px-4 py-2 text-xs sm:col-span-2">
            Create
          </button>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Collection List */}
        <div className="space-y-2.5 lg:col-span-4">
          {collections.map((col) => {
            const isSelected = col.id === activeCollection?.id;
            return (
              <div
                key={col.id}
                className={`glass-card flex items-start justify-between gap-2 rounded-2xl p-4 transition ${
                  isSelected ? 'border-[#e2b86b]/55 bg-[#1b1915]' : 'hover:border-[#e2b86b]/30'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveCollectionId(col.id)}
                  className="flex-1 text-left"
                >
                  <div className="flex items-center gap-2">
                    <FolderHeart className="h-4 w-4 text-[#e2b86b]" />
                    <h2 className="font-display text-xl font-semibold text-[#f4efe6]">
                      {col.name}
                    </h2>
                  </div>
                  {col.description && (
                    <p className="mt-1 text-xs text-[#b5aba0]">{col.description}</p>
                  )}
                  <div className="mt-2.5 flex items-center gap-2 text-[11px] text-[#9b9186]">
                    <span>{col.cocktails.length} cocktails</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      {col.is_bar_shared ? (
                        <>
                          <Globe className="h-3 w-3 text-[#e2b86b]" />
                          Bar Shared
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" />
                          Private
                        </>
                      )}
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void deleteCollection(col.id)}
                  aria-label={`Delete ${col.name}`}
                  className="rounded-lg p-1.5 text-[#9b9186] hover:bg-white/5 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Selected Collection Cocktails + Quick Assign */}
        <div className="space-y-4 lg:col-span-8">
          {activeCollection ? (
            <>
              <div className="glass-card rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-[#f3d79e]">
                      {activeCollection.name}
                    </h2>
                    {activeCollection.description && (
                      <p className="text-xs text-[#b5aba0]">{activeCollection.description}</p>
                    )}
                  </div>
                  <select
                    aria-label="Add cocktail to collection"
                    defaultValue=""
                    onChange={(e) => {
                      const cid = Number(e.target.value);
                      if (cid) {
                        void toggleCocktailInCollection(activeCollection.id, cid);
                        e.target.value = '';
                      }
                    }}
                    className="rounded-xl border border-[#e2b86b]/30 bg-[#151519] px-3 py-1.5 text-xs text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
                  >
                    <option value="">+ Add cocktail to collection…</option>
                    {cocktails
                      .filter((c) => !activeCollection.cocktails.includes(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                {activeCollection.cocktails.length === 0 ? (
                  <p className="mt-6 text-center text-xs text-[#9b9186]">
                    No cocktails in this collection yet. Use the dropdown above to add pours.
                  </p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {activeCollection.cocktails.map((cid) => {
                      const cocktail = cocktails.find((c) => c.id === cid);
                      if (!cocktail) return null;
                      return (
                        <div
                          key={cocktail.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#e2b86b]/15 bg-[#141418] p-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectCocktail(cocktail)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <img
                              src={
                                toSameOriginImageUrl(cocktail.images?.[0]?.url) ||
                                'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=200&q=70'
                              }
                              alt={cocktail.name}
                              className="h-12 w-12 shrink-0 rounded-lg object-cover"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-display text-lg font-semibold text-[#f4efe6]">
                                {cocktail.name}
                              </div>
                              <div className="text-[11px] text-[#b5aba0]">
                                {cocktail.glass?.name ?? 'Coupe'} · {cocktail.abv ?? 20}% ABV
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void toggleCocktailInCollection(activeCollection.id, cocktail.id)
                            }
                            aria-label={`Remove ${cocktail.name} from collection`}
                            className="rounded-lg p-1.5 text-[#9b9186] hover:bg-white/5 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="glass-card rounded-2xl p-10 text-center text-xs text-[#9b9186]">
              Create a collection to start curating cocktail flights.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
