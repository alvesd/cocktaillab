import { describe, expect, it, vi } from 'vitest';
import { UnconfirmedBottlesError, previewShelfScan } from './shelfScan';

type Shelf = Array<{ id: number; name: string }>;

const bourbon = { id: 10, name: 'Bourbon' };
const chartreuse = { id: 20, name: 'Green Chartreuse' };
const scanResult = { matched: [bourbon, chartreuse], unmatched: ['Mystery Bitters'] };
const notRejected = () => false;

/** A bar shelf held in memory, with switches to make its calls fail. */
function makeShelf(initial: Shelf) {
  const state = { shelf: [...initial], failReads: false, failRemovals: 0 };
  const api = {
    getBarShelf: vi.fn(async () => {
      if (state.failReads) throw new Error('offline');
      return [...state.shelf];
    }),
    batchRemoveFromBarShelf: vi.fn(async (_barId: number, ids: number[]) => {
      if (state.failRemovals > 0) {
        state.failRemovals -= 1;
        throw new Error('offline');
      }
      state.shelf = state.shelf.filter((b) => !ids.includes(b.id));
    }),
  };
  /** Behaves like barassistant/server:v6, which stocks every match despite dry_run. */
  const stockingScan = async () => {
    for (const b of scanResult.matched) {
      if (!state.shelf.some((s) => s.id === b.id)) state.shelf.push(b);
    }
    return scanResult;
  };
  return { state, api, stockingScan };
}

describe('previewShelfScan', () => {
  it('removes only the bottles that the scan added', async () => {
    const { state, api, stockingScan } = makeShelf([bourbon]);

    const res = await previewShelfScan(api, 2, stockingScan, notRejected);

    expect(res).toEqual({
      matched: [
        { ...bourbon, alreadyInShelf: true },
        { ...chartreuse, alreadyInShelf: false },
      ],
      unmatched: ['Mystery Bitters'],
    });
    expect(api.batchRemoveFromBarShelf).toHaveBeenCalledWith(2, [20]);
    expect(state.shelf).toEqual([bourbon]);
  });

  it('removes nothing when the server honours dry_run', async () => {
    const { state, api } = makeShelf([bourbon]);

    await previewShelfScan(api, 2, async () => scanResult, notRejected);

    expect(api.batchRemoveFromBarShelf).not.toHaveBeenCalled();
    expect(state.shelf).toEqual([bourbon]);
  });

  it('retries a failed removal', async () => {
    const { state, api, stockingScan } = makeShelf([]);
    state.failRemovals = 2;

    await previewShelfScan(api, 2, stockingScan, notRejected);

    expect(api.batchRemoveFromBarShelf).toHaveBeenCalledTimes(3);
    expect(state.shelf).toEqual([]);
  });

  it('names the bottles left on the shelf when they cannot be removed', async () => {
    const { state, api, stockingScan } = makeShelf([bourbon]);
    state.failRemovals = Infinity;

    const err = await previewShelfScan(api, 2, stockingScan, notRejected).catch((e) => e);

    expect(err).toBeInstanceOf(UnconfirmedBottlesError);
    expect(err.message).toMatch(/could not be removed: Green Chartreuse\./);
    expect(err.bottles).toEqual([chartreuse]);
  });

  it('still removes new matches when the shelf cannot be read after the scan', async () => {
    const { state, api, stockingScan } = makeShelf([bourbon]);

    await previewShelfScan(
      api,
      2,
      async () => {
        const res = await stockingScan();
        state.failReads = true;
        return res;
      },
      notRejected
    );

    expect(state.shelf).toEqual([bourbon]);
  });

  it('does not scan when the shelf cannot be read first', async () => {
    const { state, api } = makeShelf([]);
    state.failReads = true;
    const scan = vi.fn(async () => scanResult);

    await expect(previewShelfScan(api, 2, scan, notRejected)).rejects.toThrow('offline');
    expect(scan).not.toHaveBeenCalled();
  });

  it('reports bottles stocked by a scan whose response was lost', async () => {
    const { api, stockingScan } = makeShelf([bourbon]);
    const lostScan = async () => {
      await stockingScan();
      throw new Error('Network request failed');
    };

    const err = await previewShelfScan(api, 2, lostScan, notRejected).catch((e) => e);

    expect(err).toBeInstanceOf(UnconfirmedBottlesError);
    expect(err.message).toContain('Green Chartreuse');
    expect(err.message).not.toContain('Bourbon');
    expect(err.bottles).toEqual([chartreuse]);
  });

  it('warns that a lost scan may still add bottles later', async () => {
    const { api } = makeShelf([]);
    const lostScan = async () => {
      throw new Error('Network request failed');
    };

    await expect(previewShelfScan(api, 2, lostScan, notRejected)).rejects.toThrow(
      /Network request failed.*may still add bottles/
    );
  });

  it('passes a rejected scan through unchanged', async () => {
    const { api } = makeShelf([]);
    const rejection = new Error('Provider not configured');

    await expect(
      previewShelfScan(
        api,
        2,
        async () => {
          throw rejection;
        },
        () => true
      )
    ).rejects.toBe(rejection);
  });
});
