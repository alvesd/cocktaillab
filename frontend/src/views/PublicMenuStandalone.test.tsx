import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicMenuStandalone } from './PublicMenuStandalone';

describe('PublicMenuStandalone', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/?bar=gramercy-speakeasy');
  });

  it('fetches public menu by bar query param and filters categories and search terms', async () => {
    const user = userEvent.setup();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/public/bars/gramercy-speakeasy/menu') {
          return new Response(
            JSON.stringify({
              data: {
                is_enabled: true,
                bar: {
                  name: 'Gramercy Speakeasy',
                  is_public: true,
                  slug: 'gramercy-speakeasy',
                  subtitle: 'Cellar List',
                  description: 'Classic cocktails',
                },
                updated_at: null,
                categories: [
                  {
                    name: 'House Originals',
                    sort: 1,
                    is_enabled: true,
                    items: [
                      {
                        id: 1,
                        type: 'cocktail',
                        sort: 1,
                        name: 'Paper Plane',
                        slug: 'paper-plane',
                        public_id: 'p1',
                        description: 'Bourbon & Amaro Nonino sour',
                        image: null,
                        price: { price: 16, formatted_price: '$16', currency: 'USD' },
                      },
                    ],
                  },
                  {
                    name: 'Zero Proof',
                    sort: 2,
                    is_enabled: true,
                    items: [
                      {
                        id: 2,
                        type: 'cocktail',
                        sort: 1,
                        name: 'Citrus Fizz',
                        slug: 'citrus-fizz',
                        public_id: 'p2',
                        description: 'Bright lemon tonic',
                        image: null,
                        price: null,
                      },
                    ],
                  },
                ],
              },
            }),
            { status: 200 }
          );
        }
        return new Response(null, { status: 404 });
      })
    );

    render(<PublicMenuStandalone />);

    await screen.findByText('Paper Plane');
    expect(screen.getByText('Citrus Fizz')).toBeInTheDocument();

    // Filter by category pill
    await user.click(screen.getByRole('button', { name: 'Zero Proof' }));
    expect(screen.queryByText('Paper Plane')).not.toBeInTheDocument();
    expect(screen.getByText('Citrus Fizz')).toBeInTheDocument();

    // Reset to All and filter by search input
    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.type(screen.getByLabelText('Search menu'), 'Nonino');
    expect(screen.getByText('Paper Plane')).toBeInTheDocument();
    expect(screen.queryByText('Citrus Fizz')).not.toBeInTheDocument();
  });

  it('displays helpful 404 message when public menu is not enabled', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ message: 'Not found' }), { status: 404 }))
    );

    render(<PublicMenuStandalone />);

    await screen.findByText('Public menu for "gramercy-speakeasy" is not enabled yet.');
  });
});
