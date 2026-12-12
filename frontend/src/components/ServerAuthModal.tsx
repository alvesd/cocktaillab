import { useState } from 'react';
import { CheckCircle2, KeyRound, Server, Sparkles } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useBar } from '../context/BarContext';

interface ServerAuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function ServerAuthModal({ open, onClose }: ServerAuthModalProps) {
  const { mode, apiUrl, user, connectLiveServer, switchToDemoMode } = useBar();
  const [serverUrl, setServerUrl] = useState(apiUrl || 'http://localhost:8000/api');
  const [email, setEmail] = useState('admin@example.com');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await connectLiveServer(serverUrl, email, password);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not authenticate. Verify your Bar Assistant server is running.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Bar Assistant API Connection"
      subtitle="Connect CocktailLab to your local or self-hosted Bar Assistant v6 server"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-xl border border-[#e2b86b]/20 bg-[#151519] p-3.5">
          <div className="flex items-center gap-2.5">
            {mode === 'live' ? (
              <Server className="h-4.5 w-4.5 text-emerald-400" />
            ) : (
              <Sparkles className="h-4.5 w-4.5 text-[#e2b86b]" />
            )}
            <div>
              <div className="text-xs font-semibold text-[#f4efe6]">
                {mode === 'live' ? 'Connected to Live Bar Assistant API' : 'Speakeasy Preview Mode'}
              </div>
              <div className="text-[11px] text-[#b5aba0]">
                {mode === 'live'
                  ? `${user?.email ?? 'Authenticated'} · ${apiUrl}`
                  : 'Exploring interactive sample lounge data'}
              </div>
            </div>
          </div>
          {mode === 'live' && (
            <button
              type="button"
              onClick={() => {
                switchToDemoMode();
                onClose();
              }}
              className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-[#d8d0c5] hover:bg-white/5"
            >
              Switch to Preview
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="ba-url" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              API Base URL
            </label>
            <input
              id="ba-url"
              type="text"
              required
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="/api or http://localhost:8000/api"
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2.5 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ba-email" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Email
            </label>
            <input
              id="ba-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2.5 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ba-password" className="mb-1 block text-xs font-medium text-[#d8d0c5]">
              Password
            </label>
            <input
              id="ba-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#e2b86b]/20 bg-[#151519] px-3.5 py-2.5 text-sm text-[#f4efe6] focus:border-[#e2b86b] focus:outline-none"
            />
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-[#d8d0c5] hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-60"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {submitting ? 'Connecting…' : 'Sign In & Connect'}
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-[#e2b86b]/15 bg-[#121215] p-3 text-[11px] leading-relaxed text-[#b5aba0]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#e2b86b]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Multi-Bar & Sanctum Ready
          </div>
          CocktailLab automatically authenticates via <code className="text-[#f3d79e]">POST /api/auth/login</code> and scopes all bar requests using the <code className="text-[#f3d79e]">Bar-Assistant-Bar-Id</code> header.
        </div>
      </div>
    </ModalDialog>
  );
}
