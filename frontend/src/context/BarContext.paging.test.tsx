import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CocktailEditorModal } from '../components/CocktailEditorModal';
import { CocktailsView } from '../views/CocktailsView';
import { ShelfView } from '../views/ShelfView';
import { BarProvider, useBar } from './BarContext';

type Item = { id: number; name: string; in_bar_shelf: boolean };

const pad = (n: number) => String(n).padStart(3, '0');
const makeItems = (count: number, prefix: string): Item[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    slug: `${prefix}-${i + 1}`,
    name: `${prefix} ${pad(i + 1)}`,
    in_bar_shelf: false,
  }));

const otherBarCocktails: Item[] = [{ id: 900, name: 'Other bar recipe', in_bar_shelf: false }];

let cocktails: Item[];
let ingredients: Item[];
let bar: ReturnType<typeof useBar>;
let calls: Array<{ url: string; body: unknown }>;
/** Pages after the first wait for this, so tests can look at the half-loaded state. */
let laterPages: Promise<void>;
let releaseLaterPages: () => void;
let failLaterPages: boolean;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function paginated(url: string, items: Item[]) {
  const query = new URL(url, 'http://localhost').searchParams;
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
  bar = useBar();
  return null;
}

function renderLive(children?: React.ReactNode) {
  return render(
    <BarProvider>
      <Probe />
      {children}
    </BarProvider>
  );
}

beforeEach(() => {
  cocktails = makeItems(200, 'Recipe');
  ingredients = makeItems(320, 'Bottle');
  calls = [];
  failLaterPages = false;
  laterPages = new Promise((resolve) => {
    releaseLaterPages = resolve;
  });
  localStorage.setItem(
    'cocktaillab_session_v1',
    JSON.stringify({ mode: 'live', apiUrl: '/api', token: 'tok', barId: 2, unit: 'oz' })
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null });
      if (url.endsWith('/profile')) return json({ data: { id: 9, name: 'Host', email: 'h@e.co' } });
      if (url.endsWith('/bars')) return json({ data: [{ id: 2, slug: 'b', name: 'Bar' }] });
      if (url.includes('/cocktails?')) {
        const barId = new Headers(init?.headers).get('Bar-Assistant-Bar-Id');
        return paginated(url, barId === '3' ? otherBarCocktails : cocktails);
      }
      if (url.endsWith('/cocktails/5') && init?.method === 'DELETE') {
        cocktails = cocktails.filter((c) => c.id !== 5);
        return new Response(null, { status: 204 });
      }
      if (url.includes('/ingredients?')) return paginated(url, ingredients);
      if (url.endsWith('/menu')) {
        const item = { id: 200, type: 'cocktail', sort: 1, name: 'Recipe 200' };
        return json({
          data: {
            is_enabled: true,
            updated_at: null,
            categories: [{ name: 'House', sort: 1, is_enabled: true, items: [item] }],
          },
        });
      }
      if (url.endsWith('/shelf-from-photo')) {
        return json({ data: { stocked: [{ id: 320, name: 'Bottle 320' }], unmatched: [] } });
      }
      if (url.includes('/batch-')) return new Response(null, { status: 204 });
      return json({ data: [] });
    })
  );
});

describe('lists longer than one page', () => {
  it('shows the first page right away, then finds recipes and ingredients from the last page', async () => {
    const user = userEvent.setup();
    renderLive(
      <>
        <CocktailsView onSelectCocktail={vi.fn()} onCreateCocktail={vi.fn()} onImportRecipe={vi.fn()} />
        <ShelfView />
      </>
    );

    await screen.findByText('Recipe 001');
    await waitFor(() => expect(bar.isLoading).toBe(false));
    expect(bar.cocktails).toHaveLength(80);
    expect(bar.ingredients).toHaveLength(150);
    expect(screen.getByText('Loading the rest of your recipes…')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search cocktails'), 'Recipe 200');
    await user.type(screen.getByLabelText('Search ingredients'), 'Bottle 320');
    expect(screen.queryByText('Recipe 200')).not.toBeInTheDocument();

    releaseLaterPages();
    expect(await screen.findByText('Recipe 200')).toBeInTheDocument();
    expect(await screen.findByText('Bottle 320')).toBeInTheDocument();
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));
    expect(bar.cocktails.map((c) => c.id)).toEqual(cocktails.map((c) => c.id));
    expect(bar.ingredients).toHaveLength(320);
    expect(bar.menu.categories[0].items[0].slug).toBe('Recipe-200');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps the full list on screen during a refresh and drops recipes deleted on the server', async () => {
    releaseLaterPages();
    renderLive();
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));

    cocktails = cocktails.filter((c) => c.id !== 190);
    laterPages = new Promise((resolve) => {
      releaseLaterPages = resolve;
    });
    await act(() => bar.refreshData());
    expect(bar.cocktails).toHaveLength(200);

    releaseLaterPages();
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));
    expect(bar.cocktails).toHaveLength(199);
    expect(bar.cocktails.some((c) => c.id === 190)).toBe(false);
  });

  it('does not mix two bars when switching away and straight back', async () => {
    releaseLaterPages();
    renderLive();
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));

    act(() => bar.setActiveBarId(3));
    await waitFor(() => expect(bar.cocktails.map((c) => c.id)).toEqual([900]));
    act(() => bar.setActiveBarId(2));
    await waitFor(() => expect(bar.cocktails).toHaveLength(200));
    expect(bar.cocktails.some((c) => c.id === 900)).toBe(false);
  });

  it('does not skip a recipe when one is deleted while pages are still loading', async () => {
    renderLive();
    await waitFor(() => expect(bar.isLoading).toBe(false));

    await act(() => bar.deleteCocktail(5));
    releaseLaterPages();
    await waitFor(() => expect(bar.catalogStatus).toBe('complete'));
    expect(bar.cocktails.map((c) => c.id)).toEqual(cocktails.map((c) => c.id));
    expect(bar.cocktails).toHaveLength(199);
  });

  it('does not mix late pages into demo mode', async () => {
    renderLive();
    await waitFor(() => expect(bar.isLoading).toBe(false));

    act(() => bar.switchToDemoMode());
    const demoCount = bar.cocktails.length;
    await act(async () => {
      releaseLaterPages();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(bar.cocktails).toHaveLength(demoCount);
    expect(bar.cocktails.some((c) => c.name.startsWith('Recipe'))).toBe(false);
  });

  it('says so when later pages fail, and refuses a shelf scan against the partial list', async () => {
    failLaterPages = true;
    releaseLaterPages();
    renderLive(<ShelfView />);

    expect(await screen.findByText(/Some ingredients could not be loaded/)).toBeInTheDocument();
    await expect(bar.scanShelfPhoto(new File(['x'], 'x.jpg'))).rejects.toThrow(
      'Your full ingredient list has not loaded'
    );
    expect(calls.some((c) => c.url.endsWith('/shelf-from-photo'))).toBe(false);
  });

  it('waits for every ingredient before a scan, so stocked bottles on later pages stay stocked', async () => {
    ingredients[319].in_bar_shelf = true;
    renderLive();
    await waitFor(() => expect(bar.isLoading).toBe(false));

    const scan = bar.scanShelfPhoto(new File(['x'], 'x.jpg'));
    await act(async () => releaseLaterPages());
    const result = await scan;

    expect(result.matched).toEqual([
      expect.objectContaining({ id: 320, alreadyInShelf: true }),
    ]);
    expect(calls.some((c) => c.url.endsWith('/batch-delete'))).toBe(false);
  });

  it('keeps what was typed in the recipe editor while ingredients are still arriving', async () => {
    const user = userEvent.setup();
    function Editor() {
      const { isLoading } = useBar();
      return isLoading ? null : <CocktailEditorModal open editingCocktail={null} onClose={vi.fn()} />;
    }
    renderLive(<Editor />);
    await waitFor(() => expect(bar.ingredients).toHaveLength(150));

    const nameInput = (await screen.findAllByRole('textbox'))[0];
    await user.type(nameInput, 'My Sour');
    releaseLaterPages();
    await waitFor(() => expect(bar.ingredients).toHaveLength(320));
    expect(nameInput).toHaveValue('My Sour');
  });
});
