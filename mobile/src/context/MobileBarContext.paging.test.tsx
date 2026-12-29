import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CocktailsScreen } from '../screens/CocktailsScreen';
import { ShelfScreen } from '../screens/ShelfScreen';
import { mockSecureStoreMap } from '../test/setup';
import { MobileBarProvider, useMobileBar } from './MobileBarContext';

type Item = { id: number; name: string; in_bar_shelf: boolean; strength: number };

const makeItems = (count: number, prefix: string): Item[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `${prefix} ${String(i + 1).padStart(3, '0')}`,
    in_bar_shelf: false,
    strength: 40,
  }));

let cocktails: Item[];
let ingredients: Item[];
let bar: ReturnType<typeof useMobileBar>;
let calls: string[];
/** Pages after the first wait for this, so tests can look at the half-loaded state. */
let laterPages: Promise<void>;
let releaseLaterPages: () => void;
let failLaterPages: boolean;

const json = (data: unknown, status = 200) =>
  ({
    ok: status < 300,
    status,
    url: 'http://192.168.5.25:3100/api',
    headers: { get: (h: string) => (h === 'content-type' ? 'application/json' : null) },
    json: async () => data,
  }) as unknown as Response;

async function paginated(url: string, items: Item[]) {
  const query = new URL(url).searchParams;
  const perPage = Number(query.get('per_page'));
  const page = Number(query.get('page') ?? 1);
  if (page > 1) {
    await laterPages;
    if (failLaterPages) return json({ message: 'Server unavailable' }, 500);
  }
  return json({
    data: items.slice((page - 1) * perPage, page * perPage),
    meta: { current_page: page, last_page: Math.ceil(items.length / perPage), total: items.length },
  });
}

function Probe() {
  bar = useMobileBar();
  return null;
}

async function renderSignedIn(children?: React.ReactNode) {
  render(
    <MobileBarProvider>
      <Probe />
      {children}
    </MobileBarProvider>
  );
  await waitFor(() => expect(bar.cocktails.length).toBeGreaterThan(0));
  await waitFor(() => expect(bar.isLoading).toBe(false));
}

beforeEach(() => {
  cocktails = makeItems(200, 'Recipe');
  ingredients = makeItems(320, 'Bottle');
  calls = [];
  failLaterPages = false;
  laterPages = new Promise((resolve) => {
    releaseLaterPages = resolve;
  });
  mockSecureStoreMap.set('cocktaillab_mobile_token', 'tok');
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/profile')) return json({ data: { id: 9, name: 'Host', email: 'h@e.co' } });
    if (url.endsWith('/bars')) return json({ data: [{ id: 2, slug: 'b', name: 'Bar' }] });
    if (url.endsWith('/server/remote-config')) return json(null, 404);
    if (url.includes('/cocktails?')) return paginated(url, cocktails);
    if (url.includes('/ingredients?')) return paginated(url, ingredients);
    if (url.endsWith('/shelf-from-photo')) {
      return json({ data: { stocked: [{ id: 320, name: 'Bottle 320' }], unmatched: [] } });
    }
    if (url.includes('/batch-')) return json(null, 204);
    return json({ data: [] });
  }) as unknown as typeof fetch;
});

describe('lists longer than one page', () => {
  it('shows the first page right away, then finds a recipe from the last page', async () => {
    await renderSignedIn(<CocktailsScreen />);
    expect(bar.cocktails).toHaveLength(80);
    expect(screen.getByText('Loading the rest of your recipes…')).toBeTruthy();

    fireEvent.changeText(
      screen.getByPlaceholderText('Search cocktails or spirits...'),
      'Recipe 200'
    );
    expect(screen.queryByText('Recipe 200')).toBeNull();

    await act(async () => releaseLaterPages());
    expect(await screen.findByText('Recipe 200')).toBeTruthy();
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));
    expect(bar.cocktails.map((c) => c.id)).toEqual(cocktails.map((c) => c.id));
    expect(screen.queryByText('Loading the rest of your recipes…')).toBeNull();
  });

  it('finds an ingredient from the last page', async () => {
    releaseLaterPages();
    await renderSignedIn(<ShelfScreen onOpenScanner={jest.fn()} />);
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));

    fireEvent.press(screen.getByText('All Ingredients (320)'));
    fireEvent.changeText(
      screen.getByPlaceholderText('Search spirits, liqueurs, mixers...'),
      'Bottle 320'
    );
    expect(screen.getByText('Bottle 320')).toBeTruthy();
  });

  it('keeps the full list during a refresh and drops recipes deleted on the server', async () => {
    releaseLaterPages();
    await renderSignedIn();
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));

    cocktails = cocktails.filter((c) => c.id !== 190);
    laterPages = new Promise((resolve) => {
      releaseLaterPages = resolve;
    });
    await act(() => bar.refresh());
    expect(bar.cocktails).toHaveLength(200);

    await act(async () => releaseLaterPages());
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));
    expect(bar.cocktails).toHaveLength(199);
  });

  it('ignores late pages after signing out', async () => {
    await renderSignedIn();
    await act(() => bar.signOut());
    await act(async () => {
      releaseLaterPages();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(bar.cocktails).toEqual([]);
    expect(bar.ingredients).toEqual([]);
  });

  it('refuses a shelf scan when later pages failed', async () => {
    failLaterPages = true;
    releaseLaterPages();
    await renderSignedIn();
    await waitFor(() => expect(bar.catalogStatus).toBe('incomplete'));
    await expect(bar.scanShelfPhoto('file:///shelf.jpg')).rejects.toThrow(
      'Your full ingredient list has not loaded'
    );
    expect(calls.some((url) => url.endsWith('/shelf-from-photo'))).toBe(false);
  });

  it('waits for every ingredient before a scan, so stocked bottles on later pages stay stocked', async () => {
    ingredients[319].in_bar_shelf = true;
    await renderSignedIn();
    let result: Awaited<ReturnType<typeof bar.scanShelfPhoto>> | undefined;
    await act(async () => {
      const scan = bar.scanShelfPhoto('file:///shelf.jpg');
      releaseLaterPages();
      result = await scan;
    });
    expect(result?.matched).toEqual([expect.objectContaining({ id: 320, alreadyInShelf: true })]);
    expect(calls.some((url) => url.endsWith('/batch-delete'))).toBe(false);
  });
});
