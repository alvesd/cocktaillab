export interface CatalogPage<T> {
  items: T[];
  lastPage: number;
  total: number;
}

export type CatalogStatus = 'loading' | 'complete' | 'incomplete';

/** Reads a Laravel paginator payload. A payload without `meta` is a single, complete page. */
export function toCatalogPage<T>(payload: unknown): CatalogPage<T> {
  const body = payload as {
    data?: T[];
    meta?: { last_page?: number; total?: number };
  } | null;
  const items = Array.isArray(body?.data) ? body.data : [];
  return {
    items,
    lastPage: body?.meta?.last_page ?? 1,
    total: body?.meta?.total ?? items.length,
  };
}

interface LoadCatalogOptions<T> {
  fetchPage: (page: number) => Promise<CatalogPage<T>>;
  /** Returns false once a newer load has replaced this one. */
  isCurrent: () => boolean;
  onPage: (items: T[], page: number) => void;
  /** Called with every ID on the server, in server order. Not called if any are missing. */
  onComplete: (ids: Set<number>) => void;
}

/**
 * Loads a whole server list. `firstPage` settles as soon as there is something to show.
 * The other pages follow one at a time, so a small server is not flooded with requests.
 * `all` resolves to true only when every item was loaded.
 */
export function loadCatalog<T extends { id: number }>({
  fetchPage,
  isCurrent,
  onPage,
  onComplete,
}: LoadCatalogOptions<T>): { firstPage: Promise<void>; all: Promise<boolean> } {
  const ids = new Set<number>();
  let lastPage = 1;
  let total = 0;

  const loadPage = async (page: number): Promise<boolean> => {
    const result = await fetchPage(page);
    if (!isCurrent()) return false;
    lastPage = result.lastPage;
    total = result.total;
    result.items.forEach((item) => ids.add(item.id));
    onPage(result.items, page);
    return true;
  };

  const first = loadPage(1);
  const loadRest = async (): Promise<boolean> => {
    try {
      if (!(await first)) return false;
      for (let page = 2; page <= lastPage; page++) {
        if (!isCurrent() || !(await loadPage(page))) return false;
      }
    } catch {
      return false;
    }
    if (ids.size < total) return false;
    onComplete(ids);
    return true;
  };

  return { firstPage: first.then(() => undefined), all: loadRest() };
}

/** Updates known items in place and appends new ones. */
export function mergeById<T extends { id: number }>(current: T[], incoming: T[]): T[] {
  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const merged = current.map((item) => {
    const next = incomingById.get(item.id);
    incomingById.delete(item.id);
    return next ?? item;
  });
  return [...merged, ...incomingById.values()];
}

/**
 * Puts a fully loaded list in server order and drops items the server no longer has.
 * Items added in the app while the list was loading (not in `priorIds`) are kept.
 */
export function reconcileWithServer<T extends { id: number }>(
  current: T[],
  serverIds: Set<number>,
  priorIds: Set<number>
): T[] {
  const byId = new Map(current.map((item) => [item.id, item]));
  const added = current.filter((item) => !serverIds.has(item.id) && !priorIds.has(item.id));
  const ordered = [...serverIds]
    .map((id) => byId.get(id))
    .filter((item): item is T => item !== undefined);
  return [...added, ...ordered];
}
