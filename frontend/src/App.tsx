import { useState } from 'react';
import { BarProvider, useBar } from './context/BarContext';
import { Navbar, type NavTab } from './components/Navbar';
import { LoungeDashboard } from './views/LoungeDashboard';
import { CocktailsView } from './views/CocktailsView';
import { ShelfView } from './views/ShelfView';
import { CollectionsView } from './views/CollectionsView';
import { GuestMenuView } from './views/GuestMenuView';
import { MixologyLabView } from './views/MixologyLabView';
import { SettingsView } from './views/SettingsView';
import { CocktailDetailModal } from './components/CocktailDetailModal';
import { CocktailEditorModal } from './components/CocktailEditorModal';
import { ImportRecipeModal } from './components/ImportRecipeModal';
import { ServerAuthModal } from './components/ServerAuthModal';
import { BarManagementModal } from './components/BarManagementModal';
import { PublicMenuStandalone } from './views/PublicMenuStandalone';
import type { Cocktail } from './types/barAssistant';

function isPublicMenuMode(): boolean {
  const host = window.location.hostname.toLowerCase();
  return host.startsWith('menu.') || window.location.pathname.startsWith('/menu/');
}

function AppShell() {
  const { cocktails, error } = useBar();
  const [activeTab, setActiveTab] = useState<NavTab>('lounge');
  const [selectedCocktailId, setSelectedCocktailId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCocktail, setEditingCocktail] = useState<Cocktail | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [newBarModalOpen, setNewBarModalOpen] = useState(false);

  const selectedCocktail: Cocktail | null =
    selectedCocktailId !== null
      ? cocktails.find((c) => c.id === selectedCocktailId) ?? null
      : null;

  return (
    <div className="min-h-dvh flex flex-col">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenShareMenu={() => setActiveTab('menu')}
        onOpenServerModal={() => setServerModalOpen(true)}
        onOpenNewBarModal={() => setNewBarModalOpen(true)}
      />

      {error && (
        <div className="mx-auto mt-4 w-full max-w-7xl px-4 sm:px-6">
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/50 px-4 py-2.5 text-xs text-amber-200">
            {error}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6">
        {activeTab === 'lounge' && (
          <LoungeDashboard
            onSelectCocktail={(c) => setSelectedCocktailId(c.id)}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === 'cocktails' && (
          <CocktailsView
            onSelectCocktail={(c) => setSelectedCocktailId(c.id)}
            onCreateCocktail={() => {
              setEditingCocktail(null);
              setEditorOpen(true);
            }}
            onImportRecipe={() => setImportOpen(true)}
          />
        )}
        {activeTab === 'shelf' && <ShelfView />}
        {activeTab === 'collections' && (
          <CollectionsView onSelectCocktail={(c) => setSelectedCocktailId(c.id)} />
        )}
        {activeTab === 'menu' && (
          <GuestMenuView onSelectCocktail={(c) => setSelectedCocktailId(c.id)} />
        )}
        {activeTab === 'lab' && <MixologyLabView />}
        {activeTab === 'settings' && (
          <SettingsView onOpenServerModal={() => setServerModalOpen(true)} />
        )}
      </main>

      <CocktailDetailModal
        cocktail={selectedCocktail}
        onClose={() => setSelectedCocktailId(null)}
        onEdit={(c) => {
          setEditingCocktail(c);
          setEditorOpen(true);
        }}
      />

      <CocktailEditorModal
        open={editorOpen}
        editingCocktail={editingCocktail}
        onClose={() => {
          setEditorOpen(false);
          setEditingCocktail(null);
        }}
        onSaved={(saved) => setSelectedCocktailId(saved.id)}
      />

      <ImportRecipeModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(imported) => setSelectedCocktailId(imported.id)}
      />

      <ServerAuthModal
        open={serverModalOpen}
        onClose={() => setServerModalOpen(false)}
      />

      <BarManagementModal
        open={newBarModalOpen}
        onClose={() => setNewBarModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  if (isPublicMenuMode()) {
    return <PublicMenuStandalone />;
  }

  return (
    <BarProvider>
      <AppShell />
    </BarProvider>
  );
}
