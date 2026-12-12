import { useState } from 'react';
import { Plus, Ticket } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useBar } from '../context/BarContext';

interface BarManagementModalProps {
  open: boolean;
  onClose: () => void;
}

export function BarManagementModal({ open, onClose }: BarManagementModalProps) {
  const { createBar, joinBarByCode } = useBar();
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (tab === 'create') {
        if (!name.trim()) return;
        await createBar(name.trim(), subtitle.trim() || undefined);
      } else {
        if (!inviteCode.trim()) return;
        await joinBarByCode(inviteCode.trim());
      }
      setName('');
      setSubtitle('');
      setInviteCode('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete request');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Multi-Bar Management"
      subtitle="Each bar keeps its own cocktail library, shelf inventory, members, and public guest menu"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#e2b86b]/20 bg-[#151519] p-1">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'create' ? 'bg-[#e2b86b] text-[#12100c]' : 'text-[#b5aba0] hover:text-white'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Create Bar
          </button>
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'join' ? 'bg-[#e2b86b] text-[#12100c]' : 'text-[#b5aba0] hover:text-white'
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            Join via Code
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === 'create' ? (
            <>
              <div>
                <label htmlFor="new-bar-name" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
                  Bar Name
                </label>
                <input
                  id="new-bar-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Upstairs Whiskey Library"
                  className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2.5 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="new-bar-sub" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
                  Subtitle (optional)
                </label>
                <input
                  id="new-bar-sub"
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g., Rare Bourbons & Classic Sours"
                  className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2.5 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
                />
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="join-bar-code" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
                Bar Invite Code
              </label>
              <input
                id="join-bar-code"
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="e.g., 01H8S3VH2HTEB3D893AW8NTBBC"
                className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2.5 font-mono text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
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
              {busy ? 'Saving…' : tab === 'create' ? 'Create Bar' : 'Join Bar'}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
