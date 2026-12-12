import { useState } from 'react';
import { BarProvider, useBar } from './context/BarContext';
import { Navbar, type NavTab } from './components/Navbar';
import { LoungeDashboard } from './views/LoungeDashboard';
import { CocktailsView } from './views/CocktailsView';
import { ShelfView } from './views/ShelfView';
import { GuestMenuView } from './views/GuestMenuView';
import { MixologyLabView } from './views/MixologyLabView';
import { CocktailDetailModal } from './components/CocktailDetailModal';
import { ServerAuthModal } from './components/ServerAuthModal';
import { BarManagementModal } from './components/BarManagementModal';
import type { Cocktail } from './types/barAssistant';

function AppShell() {
  const { cocktails, error } = useBar();
  const [activeTab, setActiveTab] = useState<NavTab>('lounge');
  const [selectedCocktailId, setSelectedCocktailId] = useState<number | null>(null);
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
          <CocktailsView onSelectCocktail={(c) => setSelectedCocktailId(c.id)} />
        )}
        {activeTab === 'shelf' && <ShelfView />}
        {activeTab === 'menu' && (
          <GuestMenuView onSelectCocktail={(c) => setSelectedCocktailId(c.id)} />
        )}
        {activeTab === 'lab' && <MixologyLabView />}
      </main>

      <CocktailDetailModal
        cocktail={selectedCocktail}
        onClose={() => setSelectedCocktailId(null)}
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
  return (
    <BarProvider>
      <AppShell />
    </BarProvider>
  );
}
