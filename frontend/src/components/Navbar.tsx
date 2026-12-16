import { useState } from 'react';
import {
  ChevronDown,
  FlaskConical,
  FolderHeart,
  LayoutDashboard,
  Martini,
  Plus,
  QrCode,
  Server,
  Settings,
  Sparkles,
  Wine,
} from 'lucide-react';
import { useBar } from '../context/BarContext';
import type { UnitSystem } from '../types/barAssistant';

export type NavTab = 'lounge' | 'cocktails' | 'shelf' | 'collections' | 'menu' | 'lab' | 'settings';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenShareMenu: () => void;
  onOpenServerModal: () => void;
  onOpenNewBarModal: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'lounge', label: 'Lounge', icon: LayoutDashboard },
  { id: 'cocktails', label: 'Cocktails', icon: Martini },
  { id: 'shelf', label: 'Shelf', icon: Wine },
  { id: 'collections', label: 'Collections', icon: FolderHeart },
  { id: 'menu', label: 'Menu', icon: QrCode },
  { id: 'lab', label: 'Lab', icon: FlaskConical },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Navbar({
  activeTab,
  onSelectTab,
  onOpenShareMenu,
  onOpenServerModal,
  onOpenNewBarModal,
}: NavbarProps) {
  const { bars, activeBar, setActiveBarId, unit, setUnit, mode } = useBar();
  const [barMenuOpen, setBarMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-[#e2b86b]/15 bg-[#0e0e10]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:px-6 lg:flex-nowrap">
        {/* Brand + Bar Switcher */}
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('lounge')}
            className="flex items-center gap-2 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e2b86b]/35 bg-[#1a1814] text-[#e2b86b] shadow-[0_0_20px_-6px_rgba(226,184,107,0.45)]">
              <Martini className="h-4 w-4" />
            </span>
            <span className="font-display text-2xl font-semibold tracking-wide text-[#f4efe6]">
              Cocktail<span className="text-[#e2b86b]">Lab</span>
            </span>
          </button>

          {/* Multi-Bar Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setBarMenuOpen((v) => !v)}
              aria-expanded={barMenuOpen}
              className="flex items-center gap-1.5 rounded-xl border border-[#e2b86b]/20 bg-[#17171b] px-2.5 py-1.5 text-xs font-medium text-[#f4efe6] transition hover:border-[#e2b86b]/45"
            >
              <span className="max-w-[140px] truncate xl:max-w-[190px]">{activeBar.name}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#e2b86b]" />
            </button>

            {barMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setBarMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="glass-card absolute left-0 z-50 mt-2 w-64 rounded-xl p-1.5 shadow-2xl">
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#b5aba0] uppercase">
                    Your Bars ({bars.length})
                  </div>
                  <div className="space-y-0.5">
                    {bars.map((bar) => {
                      const isActive = bar.id === activeBar.id;
                      return (
                        <button
                          key={bar.id}
                          type="button"
                          onClick={() => {
                            setActiveBarId(bar.id);
                            setBarMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            isActive
                              ? 'bg-[#e2b86b]/15 text-[#f3d79e]'
                              : 'text-[#d8d0c5] hover:bg-white/5'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{bar.name}</div>
                            {bar.subtitle && (
                              <div className="truncate text-[11px] text-[#9b9186]">
                                {bar.subtitle}
                              </div>
                            )}
                          </div>
                          {isActive && (
                            <span className="ml-2 h-2 w-2 shrink-0 rounded-full bg-[#e2b86b]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 border-t border-[#e2b86b]/15 pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBarMenuOpen(false);
                        onOpenNewBarModal();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#e2b86b] transition hover:bg-[#e2b86b]/10"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Edit / Create / Join Bar
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary" className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-1 lg:order-2 lg:w-auto lg:pb-0">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border border-[#e2b86b]/35 bg-[#e2b86b]/14 text-[#f3d79e]'
                    : 'border border-transparent text-[#b5aba0] hover:bg-white/5 hover:text-[#f4efe6]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="order-2 flex items-center gap-2 lg:order-3">
          {/* Unit Switcher */}
          <div
            role="group"
            aria-label="Measurement units"
            className="hidden items-center rounded-xl border border-[#e2b86b]/20 bg-[#17171b] p-0.5 sm:flex"
          >
            {(['oz', 'ml', 'cl'] as UnitSystem[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold uppercase transition ${
                  unit === u
                    ? 'bg-[#e2b86b] text-[#12100c]'
                    : 'text-[#b5aba0] hover:text-[#f4efe6]'
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          {/* API Mode / Server */}
          <button
            type="button"
            onClick={onOpenServerModal}
            className="flex items-center gap-1.5 rounded-xl border border-[#e2b86b]/20 bg-[#17171b] px-2.5 py-1.5 text-xs font-medium text-[#d8d0c5] transition hover:border-[#e2b86b]/45"
            title="Configure Bar Assistant API Server"
          >
            {mode === 'live' ? (
              <>
                <Server className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Live API</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 text-[#e2b86b]" />
                <span className="hidden sm:inline">Preview</span>
              </>
            )}
          </button>

          {/* Share Public Menu CTA */}
          <button
            type="button"
            onClick={onOpenShareMenu}
            className="btn-gold flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share Menu</span>
          </button>
        </div>
      </div>
    </header>
  );
}
