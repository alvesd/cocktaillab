import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ShelfScanConfirmModal } from './ShelfScanConfirmModal';
import type { ShelfPhotoResult } from '../types/barAssistant';

describe('ShelfScanConfirmModal', () => {
  const sampleResult: ShelfPhotoResult = {
    matched: [
      { id: 1, name: 'Bourbon Whiskey', alreadyInShelf: true },
      { id: 14, name: 'Green Chartreuse', alreadyInShelf: false },
      { id: 25, name: 'Absinthe Verte', alreadyInShelf: false },
    ],
    unmatched: ['Mystery Amaro'],
  };

  it('shows scanning spinner and disables confirm while scanning', () => {
    render(
      <ShelfScanConfirmModal
        open
        photoPreviewUrl="blob:preview"
        scanning
        saving={false}
        error={null}
        result={null}
        barName="Darrin's Speakeasy"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Identifying bottles on your Darrin's Speakeasy shelf/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm & Add 0 Bottles/i })).toBeDisabled();
  });

  it('pre-selects only new matches, separates existing shelf bottles, and allows toggling/select-all/clear', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(undefined);

    render(
      <ShelfScanConfirmModal
        open
        photoPreviewUrl="blob:preview"
        scanning={false}
        saving={false}
        error={null}
        result={sampleResult}
        barName="Wigwam Spirits"
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    expect(screen.getByText('New Additions (2)')).toBeInTheDocument();
    expect(screen.getByText('Already on Shelf (1)')).toBeInTheDocument();
    expect(screen.getByText('Bourbon Whiskey')).toBeInTheDocument();
    expect(screen.getByText('Mystery Amaro')).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /Confirm & Add 2 Bottles/i });
    expect(confirmBtn).toBeEnabled();

    // Deselect one item -> 1 bottle selected
    await user.click(screen.getByRole('button', { name: /Green Chartreuse/i }));
    expect(screen.getByRole('button', { name: /Confirm & Add 1 Bottle$/i })).toBeEnabled();

    // Clear all -> 0 bottles, disabled
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('button', { name: /Confirm & Add 0 Bottles/i })).toBeDisabled();

    // Select All -> both new IDs
    await user.click(screen.getByRole('button', { name: 'Select All' }));
    await user.click(screen.getByRole('button', { name: /Confirm & Add 2 Bottles/i }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith([14, 25], []);
  });

  it('allows selecting unmatched labels for Create & Add when catalog matches are empty', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(undefined);

    render(
      <ShelfScanConfirmModal
        open
        photoPreviewUrl={null}
        scanning={false}
        saving={false}
        error={null}
        result={{ matched: [], unmatched: ['Mystery Amaro'] }}
        barName="Gramercy Speak Easy"
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    const confirmBtn = screen.getByRole('button', { name: /Confirm & Add 0 Bottles/i });
    expect(confirmBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Mystery Amaro/i }));
    expect(screen.getByText('Create & Add')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Confirm & Add 1 Bottle$/i }));
    expect(onConfirm).toHaveBeenCalledWith([], ['Mystery Amaro']);
  });

  it('renders error and empty-match states cleanly', () => {
    const { rerender } = render(
      <ShelfScanConfirmModal
        open
        photoPreviewUrl={null}
        scanning={false}
        saving={false}
        error="HTTP 400: API key not valid."
        result={null}
        barName="Wigwam Spirits"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    expect(screen.getByText('HTTP 400: API key not valid.')).toBeInTheDocument();

    rerender(
      <ShelfScanConfirmModal
        open
        photoPreviewUrl={null}
        scanning={false}
        saving={false}
        error={null}
        result={{
          matched: [{ id: 1, name: 'Bourbon Whiskey', alreadyInShelf: true }],
          unmatched: [],
        }}
        barName="Wigwam Spirits"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Every matched bottle from this photo is already in your shelf inventory/i)
    ).toBeInTheDocument();

    rerender(
      <ShelfScanConfirmModal
        open
        photoPreviewUrl={null}
        scanning={false}
        saving={false}
        error={null}
        result={{ matched: [], unmatched: [] }}
        barName="Wigwam Spirits"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    expect(screen.getByText(/No catalog bottles matched this photo/i)).toBeInTheDocument();
  });
});
