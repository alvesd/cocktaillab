import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Loader2, Sparkles } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import type { ShelfPhotoResult } from '../types/barAssistant';

interface UseShelfPhotoScannerOptions {
  scanShelfPhoto: (file: File) => Promise<ShelfPhotoResult>;
  confirmScannedBottles: (ingredientIds: number[], unmatchedNames?: string[]) => Promise<void>;
}

export function useShelfPhotoScanner({
  scanShelfPhoto,
  confirmScannedBottles,
}: UseShelfPhotoScannerOptions) {
  const [modalOpen, setModalOpen] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ShelfPhotoResult | null>(null);
  const [addedNames, setAddedNames] = useState<string[] | null>(null);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const previewUrl = URL.createObjectURL(file);
    setPhotoPreviewUrl(previewUrl);
    setScanError(null);
    setScanResult(null);
    setAddedNames(null);
    setModalOpen(true);
    setScanning(true);

    try {
      const res = await scanShelfPhoto(file);
      setScanResult(res);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to analyze shelf photo.');
    } finally {
      setScanning(false);
    }
  };

  const handleClose = () => {
    if (saving) return;
    setModalOpen(false);
    setPhotoPreviewUrl(null);
    setScanResult(null);
    setScanError(null);
  };

  const handleConfirm = async (selectedIds: number[], selectedUnmatched: string[] = []) => {
    if (selectedIds.length === 0 && selectedUnmatched.length === 0) return;
    setSaving(true);
    setScanError(null);
    try {
      await confirmScannedBottles(selectedIds, selectedUnmatched);
      const idSet = new Set(selectedIds);
      const confirmedNames = (scanResult?.matched ?? [])
        .filter((m) => idSet.has(m.id))
        .map((m) => m.name);
      setAddedNames([...confirmedNames, ...selectedUnmatched]);
      setModalOpen(false);
      setPhotoPreviewUrl(null);
      setScanResult(null);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Could not update shelf inventory.');
    } finally {
      setSaving(false);
    }
  };

  return {
    modalOpen,
    photoPreviewUrl,
    scanning,
    saving,
    scanError,
    scanResult,
    addedNames,
    handleFileChange,
    handleClose,
    handleConfirm,
  };
}

interface ShelfScanConfirmModalProps {
  open: boolean;
  photoPreviewUrl: string | null;
  scanning: boolean;
  saving: boolean;
  error: string | null;
  result: ShelfPhotoResult | null;
  barName: string;
  onClose: () => void;
  onConfirm: (selectedIds: number[], selectedUnmatched: string[]) => Promise<void>;
}

export function ShelfScanConfirmModal({
  open,
  photoPreviewUrl,
  scanning,
  saving,
  error,
  result,
  barName,
  onClose,
  onConfirm,
}: ShelfScanConfirmModalProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [selectedUnmatched, setSelectedUnmatched] = useState<string[]>([]);

  useEffect(() => {
    if (!result) {
      setSelectedIds([]);
      setSelectedUnmatched([]);
      return;
    }
    setSelectedIds(result.matched.filter((m) => !m.alreadyInShelf).map((m) => m.id));
    setSelectedUnmatched([]);
  }, [result]);

  const newMatches = result?.matched.filter((m) => !m.alreadyInShelf) ?? [];
  const existingMatches = result?.matched.filter((m) => m.alreadyInShelf) ?? [];
  const unmatchedLabels = result?.unmatched ?? [];
  const totalSelected = selectedIds.length + selectedUnmatched.length;

  const toggleId = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleUnmatched = (label: string) => {
    setSelectedUnmatched((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Confirm Shelf Additions"
      subtitle={`Review AI-detected bottles before adding them to ${barName}`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        {photoPreviewUrl && (
          <div className="overflow-hidden rounded-xl border border-[#e2b86b]/20 bg-[#121215]">
            <img
              src={photoPreviewUrl}
              alt="Scanned shelf preview"
              className="h-44 w-full object-cover"
            />
          </div>
        )}

        {scanning ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#e2b86b]" />
            <p className="text-xs text-[#b5aba0]">
              Identifying bottles on your {barName} shelf…
            </p>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 p-4 text-xs text-rose-200">
            {error}
          </div>
        ) : result ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#f3d79e]">
                <Sparkles className="h-3.5 w-3.5 text-[#e2b86b]" />
                <span>
                  New Additions ({newMatches.length})
                </span>
              </div>
              {newMatches.length > 0 && (
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setSelectedIds(newMatches.map((m) => m.id))}
                    className="text-[#e2b86b] hover:underline disabled:opacity-50"
                  >
                    Select All
                  </button>
                  <span className="text-[#6e665d]">·</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setSelectedIds([])}
                    className="text-[#b5aba0] hover:underline disabled:opacity-50"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {newMatches.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#141418] p-4 text-xs text-[#b5aba0]">
                {existingMatches.length > 0
                  ? 'Every matched bottle from this photo is already in your shelf inventory.'
                  : 'No catalog bottles matched this photo. Try a closer, well-lit shot of the labels.'}
              </div>
            ) : (
              <ul className="divide-y divide-[#e2b86b]/10 rounded-xl border border-[#e2b86b]/20 bg-[#141418]">
                {newMatches.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => toggleId(item.id)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-white/5 disabled:opacity-60"
                      >
                        <span className="flex items-center gap-3">
                          {checked ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-[#8b8177]" />
                          )}
                          <span className="font-medium text-[#f4efe6]">{item.name}</span>
                        </span>
                        <span className="rounded-full border border-[#e2b86b]/25 bg-[#e2b86b]/10 px-2 py-0.5 text-[10px] font-medium text-[#f3d79e]">
                          {checked ? 'Will Add' : 'Skip'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {existingMatches.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold tracking-wider text-[#9b9186] uppercase">
                  Already on Shelf ({existingMatches.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {existingMatches.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {item.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {unmatchedLabels.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold tracking-wider text-[#9b9186] uppercase">
                    Unmatched Labels ({unmatchedLabels.length})
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setSelectedUnmatched([...unmatchedLabels])}
                      className="text-[#e2b86b] hover:underline disabled:opacity-50"
                    >
                      Create All
                    </button>
                    <span className="text-[#6e665d]">·</span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setSelectedUnmatched([])}
                      className="text-[#b5aba0] hover:underline disabled:opacity-50"
                    >
                      Skip All
                    </button>
                  </div>
                </div>
                <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#141418]">
                  {unmatchedLabels.map((label) => {
                    const checked = selectedUnmatched.includes(label);
                    return (
                      <li key={label}>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => toggleUnmatched(label)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-xs transition hover:bg-white/5 disabled:opacity-60"
                        >
                          <span className="flex items-center gap-2.5">
                            {checked ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0 text-[#8b8177]" />
                            )}
                            <span className="font-medium text-[#f4efe6]">{label}</span>
                          </span>
                          <span className="rounded-full border border-[#e2b86b]/25 bg-[#e2b86b]/10 px-2 py-0.5 text-[10px] font-medium text-[#f3d79e]">
                            {checked ? 'Create & Add' : 'Skip'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#e2b86b]/15 pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-[#151519] px-4 py-2 text-xs font-medium text-[#d8d0c5] hover:bg-white/5 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={scanning || saving || totalSelected === 0}
            onClick={() => void onConfirm(selectedIds, selectedUnmatched)}
            className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {saving
              ? 'Updating Shelf…'
              : `Confirm & Add ${totalSelected} Bottle${totalSelected === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
