import type { ShelfPhotoResult } from '../types/barAssistant';

export interface ShelfBottle {
  id: number;
  name: string;
}

export interface ShelfScanApi {
  getBarShelf(barId: number): Promise<ShelfBottle[]>;
  batchRemoveFromBarShelf(barId: number, ingredientIds: number[]): Promise<void>;
}

/** The scan left, or may have left, bottles on the shelf that the user never confirmed. */
export class UnconfirmedBottlesError extends Error {
  readonly bottles: ShelfBottle[];

  constructor(message: string, bottles: ShelfBottle[] = []) {
    super(message);
    this.name = 'UnconfirmedBottlesError';
    this.bottles = bottles;
  }
}

const REMOVE_ATTEMPTS = 3;
const RETRY_DELAY_MS = 400;

const listNames = (bottles: ShelfBottle[]) => bottles.map((b) => b.name).join(', ');

async function removeWithRetry(api: ShelfScanApi, barId: number, ids: number[]): Promise<boolean> {
  for (let attempt = 1; attempt <= REMOVE_ATTEMPTS; attempt++) {
    try {
      await api.batchRemoveFromBarShelf(barId, ids);
      return true;
    } catch {
      if (attempt < REMOVE_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
      }
    }
  }
  return false;
}

/**
 * Runs a shelf scan so that nothing stays on the shelf without the user's confirmation.
 *
 * The upstream barassistant/server image ignores `dry_run` and stocks every match, so the
 * shelf is read from the server before and after the scan and anything the scan added is
 * removed. A server that honours `dry_run` adds nothing, so nothing is removed.
 *
 * `wasRejected` tells whether an error means that the server refused the scan outright.
 */
export async function previewShelfScan(
  api: ShelfScanApi,
  barId: number,
  scan: () => Promise<ShelfPhotoResult>,
  wasRejected: (err: unknown) => boolean
): Promise<ShelfPhotoResult> {
  // Must come from the server: the ingredient list held by the app is a single page and can
  // be stale, and a bottle missing from it would be treated as added by this scan.
  const before = new Set((await api.getBarShelf(barId)).map((b) => b.id));

  let result: ShelfPhotoResult;
  try {
    result = await scan();
  } catch (err) {
    if (wasRejected(err)) throw err;

    // The server may have stocked matches before the response was lost.
    const after = await api.getBarShelf(barId).catch(() => null);
    const added = after?.filter((b) => !before.has(b.id)) ?? [];
    if (added.length > 0) {
      throw new UnconfirmedBottlesError(
        `The scan did not finish, but these bottles appeared on your shelf while it ran: ${listNames(added)}. Remove any you did not add yourself.`,
        added
      );
    }
    const reason = err instanceof Error ? err.message : 'Unable to analyze shelf photo.';
    throw new UnconfirmedBottlesError(
      `The scan did not finish (${reason}). The server may still add bottles from this photo, so check your shelf before scanning again.`
    );
  }

  const matched = result.matched.map((m) => ({ ...m, alreadyInShelf: before.has(m.id) }));
  const newMatches = matched.filter((m) => !m.alreadyInShelf);

  if (newMatches.length > 0) {
    const after = await api.getBarShelf(barId).catch(() => null);
    const afterIds = after && new Set(after.map((b) => b.id));
    const unconfirmed = newMatches
      .filter((m) => !afterIds || afterIds.has(m.id))
      .map(({ id, name }) => ({ id, name }));

    if (
      unconfirmed.length > 0 &&
      !(await removeWithRetry(
        api,
        barId,
        unconfirmed.map((b) => b.id)
      ))
    ) {
      throw new UnconfirmedBottlesError(
        afterIds
          ? `The server added these bottles to your shelf before you confirmed them, and they could not be removed: ${listNames(unconfirmed)}. Remove them from your shelf, then scan again.`
          : `The connection dropped after the scan, so these bottles may be on your shelf without your confirmation: ${listNames(unconfirmed)}. Check your shelf, then scan again.`,
        afterIds ? unconfirmed : []
      );
    }
  }

  return { matched, unmatched: result.unmatched };
}
