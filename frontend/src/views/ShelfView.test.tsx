import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useBar, BarProvider } from '../context/BarContext';
import { ShelfView } from './ShelfView';

function renderShelfWithProvider() {
  return render(
    <BarProvider>
      <ShelfView />
    </BarProvider>
  );
}

describe('ShelfView & BarProvider', () => {
  it('filters by search query and shelf/shopping-list tabs in demo mode', async () => {
    const user = userEvent.setup();
    renderShelfWithProvider();

    expect(screen.getByText('Bourbon Whiskey')).toBeInTheDocument();
    expect(screen.getByText('Green Chartreuse')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /On Shelf \(/i }));
    expect(screen.getByText('Bourbon Whiskey')).toBeInTheDocument();
    expect(screen.queryByText('Green Chartreuse')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Shopping List \(/i }));
    expect(screen.getByText('Green Chartreuse')).toBeInTheDocument();
    expect(screen.queryByText('Bourbon Whiskey')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /All Ingredients \(/i }));
    await user.type(screen.getByLabelText('Search ingredients'), 'Chartreuse');
    expect(screen.getByText('Green Chartreuse')).toBeInTheDocument();
    expect(screen.getByText('Yellow Chartreuse')).toBeInTheDocument();
    expect(screen.queryByText('Bourbon Whiskey')).not.toBeInTheDocument();
  });

  it('marks an in-shelf bottle as All Out (moves it to Shopping List and removes from shelf)', async () => {
    const user = userEvent.setup();
    renderShelfWithProvider();

    await user.type(screen.getByLabelText('Search ingredients'), 'Bourbon Whiskey');
    const card = screen.getByRole('heading', { name: 'Bourbon Whiskey' }).closest('.glass-card') as HTMLElement;
    await user.click(within(card).getByRole('button', { name: 'All Out' }));

    expect(
      screen.getByText(/Marked Bourbon Whiskey as all out — removed from shelf and added to Shopping List\./i)
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Search ingredients'));
    await user.click(screen.getByRole('button', { name: /Shopping List \(/i }));
    expect(screen.getByText('Bourbon Whiskey')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /On Shelf \(/i }));
    expect(screen.queryByText('Bourbon Whiskey')).not.toBeInTheDocument();
  });

  it('supports inline Delete confirmation (cancel and confirm) and Add Bottle', async () => {
    const user = userEvent.setup();
    renderShelfWithProvider();

    // Cancel delete keeps ingredient
    await user.click(screen.getByRole('button', { name: 'Delete Craft Vodka' }));
    expect(screen.getByText(/Delete “Craft Vodka”\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Craft Vodka')).toBeInTheDocument();

    // Confirm delete removes ingredient
    await user.click(screen.getByRole('button', { name: 'Delete Craft Vodka' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(
      screen.getByText(/Deleted Craft Vodka from available ingredients\./i)
    ).toBeInTheDocument();
    expect(screen.queryByText('Craft Vodka')).not.toBeInTheDocument();

    // Add custom bottle
    await user.click(screen.getByRole('button', { name: 'Add Bottle' }));
    await user.type(
      screen.getByPlaceholderText(/Bottle name \(e\.g\., Blanton's Single Barrel\)/i),
      'Malort Reserve'
    );
    await user.click(screen.getByRole('button', { name: 'Save to Shelf' }));
    expect(screen.getByText('Malort Reserve')).toBeInTheDocument();
  });

  it('rolls back auto-stocked AI scan matches until confirmed and handles live All Out + failure rollback & Delete', async () => {
    const user = userEvent.setup();

    localStorage.setItem(
      'cocktaillab_session_v1',
      JSON.stringify({
        mode: 'live',
        apiUrl: '/api',
        token: 'live-token',
        barId: 2,
        unit: 'oz',
      })
    );

    const liveIngredients = [
      {
        id: 101,
        slug: 'bourbon-live',
        name: 'Buffalo Trace Bourbon',
        strength: 45,
        description: 'Kentucky straight bourbon',
        origin: 'USA',
        color: '#b4621a',
        in_bar_shelf: true,
        in_shopping_list: false,
      },
      {
        id: 102,
        slug: 'chartreuse-live',
        name: 'Green Chartreuse',
        strength: 55,
        description: 'Herbal liqueur',
        origin: 'France',
        color: '#6e9a3d',
        in_bar_shelf: false,
        in_shopping_list: false,
      },
    ];

    const calls: Array<{ url: string; method: string; body: unknown }> = [];
    let failNextBatchDelete = false;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const rawBody = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body ?? null;
      calls.push({ url, method, body: rawBody });

      if (url.endsWith('/profile')) {
        return new Response(
          JSON.stringify({ data: { id: 9, name: 'Darrin', email: 'darrin@example.com' } }),
          { status: 200 }
        );
      }
      if (url.endsWith('/bars')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 2,
                slug: 'gramercy',
                name: 'Gramercy',
                subtitle: null,
                description: null,
                invite_code: null,
                status: 'active',
                is_public: true,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/stats/totals')) {
        return new Response(
          JSON.stringify({
            data: {
              total_cocktails: 0,
              total_ingredients: liveIngredients.length,
              total_favorited_cocktails: 0,
              total_shelf_cocktails: 0,
              total_bar_shelf_ingredients: 1,
              total_bar_shelf_cocktails: 0,
              total_collections: 0,
              total_bar_members: 1,
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/cocktails?')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.includes('/inventory/ingredients?')) {
        const shelf = [{ id: 101, name: 'Buffalo Trace Bourbon' }];
        // Like barassistant/server:v6, the scan stocks its matches despite dry_run
        if (calls.some((c) => c.url.endsWith('/generate/shelf-from-photo'))) {
          shelf.push({ id: 102, name: 'Green Chartreuse' });
        }
        return new Response(JSON.stringify({ data: shelf }), { status: 200 });
      }
      if (url.includes('/ingredients?per_page=')) {
        return new Response(JSON.stringify({ data: liveIngredients }), { status: 200 });
      }
      if (url.includes('/recommend')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.endsWith('/menu')) {
        return new Response(
          JSON.stringify({ data: { is_enabled: true, updated_at: null, categories: [] } }),
          { status: 200 }
        );
      }
      if (url.includes('/collections?include=cocktails')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.endsWith('/generate/shelf-from-photo')) {
        return new Response(
          JSON.stringify({
            data: {
              stocked: [
                { id: 101, name: 'Buffalo Trace Bourbon' },
                { id: 102, name: 'Green Chartreuse' },
              ],
              unmatched: ['Forthave Red Aperitivo'],
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/ingredients') && method === 'POST') {
        return new Response(
          JSON.stringify({
            data: {
              id: 205,
              slug: 'forthave-red-aperitivo',
              name: 'Forthave Red Aperitivo',
              strength: 0,
              description: null,
              origin: null,
              color: null,
              in_bar_shelf: false,
              in_shopping_list: false,
            },
          }),
          { status: 201 }
        );
      }
      if (url.endsWith('/inventory/ingredients/batch-delete')) {
        if (failNextBatchDelete) {
          failNextBatchDelete = false;
          return new Response(JSON.stringify({ message: 'Server unavailable' }), { status: 500 });
        }
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/inventory/ingredients/batch-store')) {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/shopping-list/batch-store')) {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/ingredients/102') && method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const { container } = renderShelfWithProvider();

    await screen.findByText('Buffalo Trace Bourbon');
    expect(screen.getByText('Green Chartreuse')).toBeInTheDocument();

    // 1. Live AI Scan: rolls back new match 102 immediately, then batch-store on confirmation
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['photo'], 'shelf.jpg', { type: 'image/jpeg' });
    await user.upload(fileInput, file);

    await screen.findByText('New Additions (1)');
    await waitFor(() => {
      expect(
        calls.some(
          (c) =>
            c.url.endsWith('/bars/2/inventory/ingredients/batch-delete') &&
            JSON.stringify(c.body) === JSON.stringify({ ingredients: [102] })
        )
      ).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: /Forthave Red Aperitivo/i }));
    await user.click(screen.getByRole('button', { name: /Confirm & Add 2 Bottles/i }));
    await waitFor(() => {
      expect(
        calls.some(
          (c) =>
            c.url.endsWith('/ingredients') &&
            c.method === 'POST' &&
            JSON.stringify(c.body) === JSON.stringify({ name: 'Forthave Red Aperitivo' })
        )
      ).toBe(true);
      expect(
        calls.some(
          (c) =>
            c.url.endsWith('/bars/2/inventory/ingredients/batch-store') &&
            JSON.stringify(c.body) === JSON.stringify({ ingredients: [102, 205] })
        )
      ).toBe(true);
    });

    // 2. Live All Out rollback on failure
    failNextBatchDelete = true;
    const bourbonCard = screen
      .getByRole('heading', { name: 'Buffalo Trace Bourbon' })
      .closest('.glass-card') as HTMLElement;
    await user.click(within(bourbonCard).getByRole('button', { name: 'All Out' }));
    await screen.findByText('Server unavailable');
    // Bourbon should remain In Shelf after rollback
    expect(within(bourbonCard).getByRole('button', { name: 'In Shelf' })).toBeInTheDocument();

    // 3. Live All Out success
    await user.click(within(bourbonCard).getByRole('button', { name: 'All Out' }));
    await screen.findByText(/Marked Buffalo Trace Bourbon as all out/i);
    expect(
      calls.some(
        (c) =>
          c.url.endsWith('/members/9/shopping-list/batch-store') &&
          JSON.stringify(c.body) === JSON.stringify({ ingredients: [101] })
      )
    ).toBe(true);

    // 4. Live Delete ingredient
    await user.click(screen.getByRole('button', { name: 'Delete Green Chartreuse' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await screen.findByText(/Deleted Green Chartreuse from available ingredients\./i);
    expect(calls.some((c) => c.url.endsWith('/ingredients/102') && c.method === 'DELETE')).toBe(true);
  });

  it('never leaks demo bars, ingredients, or collections in an empty live bar', async () => {
    localStorage.setItem(
      'cocktaillab_session_v1',
      JSON.stringify({
        mode: 'live',
        apiUrl: '/api',
        token: 'live-token',
        barId: 2,
        unit: 'oz',
      })
    );

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/profile')) {
          return new Response(
            JSON.stringify({ data: { id: 9, name: 'Darrin', email: 'darrin@example.com' } }),
            { status: 200 }
          );
        }
        if (url.endsWith('/bars')) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: 2,
                  slug: 'gramercy-speak-easy',
                  name: 'Gramercy Speak Easy',
                  subtitle: null,
                  description: null,
                  invite_code: null,
                  status: 'active',
                  is_public: false,
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.includes('/stats/totals')) {
          return new Response(
            JSON.stringify({
              data: {
                total_cocktails: 0,
                total_ingredients: 0,
                total_favorited_cocktails: 0,
                total_shelf_cocktails: 0,
                total_bar_shelf_ingredients: 0,
                total_bar_shelf_cocktails: 0,
                total_collections: 0,
                total_bar_members: 1,
              },
            }),
            { status: 200 }
          );
        }
        if (
          url.includes('/cocktails?') ||
          url.includes('/ingredients?') ||
          url.includes('/recommend') ||
          url.includes('/collections?include=cocktails')
        ) {
          return new Response(JSON.stringify({ data: [] }), { status: 200 });
        }
        if (url.endsWith('/menu')) {
          return new Response(
            JSON.stringify({ data: { is_enabled: false, updated_at: null, categories: [] } }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );

    function LiveProbe() {
      const { activeBar, collections } = useBar();
      return (
        <div>
          <span data-testid="live-bar-name">{activeBar.name}</span>
          <span data-testid="live-collections">{JSON.stringify(collections)}</span>
        </div>
      );
    }

    render(
      <BarProvider>
        <LiveProbe />
        <ShelfView />
      </BarProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('live-bar-name')).toHaveTextContent('Gramercy Speak Easy');
    });

    expect(screen.getByTestId('live-collections')).toHaveTextContent('[]');
    expect(screen.queryByText("Darrin's Speakeasy Lounge")).not.toBeInTheDocument();
    expect(screen.queryByText('Bourbon Whiskey')).not.toBeInTheDocument();
    expect(screen.queryByText('Prohibition Legends')).not.toBeInTheDocument();
    expect(screen.getByText('All Ingredients (0)')).toBeInTheDocument();
  });
});
