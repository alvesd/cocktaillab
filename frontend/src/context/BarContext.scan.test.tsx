import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BarProvider, useBar } from './BarContext';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const bottle = (id: number, name: string, inShelf: boolean) => ({
  id,
  name,
  slug: name.toLowerCase(),
  strength: 40,
  in_bar_shelf: inShelf,
  in_shopping_list: false,
});

describe('scanShelfPhoto in live mode', () => {
  let shelf: Array<{ id: number; name: string }>;
  let failRemovals: boolean;
  let removed: number[][];

  beforeEach(() => {
    shelf = [
      { id: 10, name: 'Bourbon' },
      { id: 900, name: 'Zucca' },
    ];
    failRemovals = false;
    removed = [];
    localStorage.clear();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/generate/shelf-from-photo')) {
        // Like barassistant/server:v6, stock the matches despite dry_run
        shelf.push({ id: 20, name: 'Campari' });
        return json({
          data: {
            stocked: [
              { id: 20, name: 'Campari' },
              { id: 900, name: 'Zucca' },
            ],
            unmatched: [],
          },
        });
      }
      if (url.includes('/inventory/ingredients?')) return json({ data: shelf });
      if (url.endsWith('/batch-delete')) {
        if (failRemovals) return json({ message: 'Server Error' }, 500);
        removed.push(JSON.parse(String(init?.body)).ingredients);
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/profile')) return json({ data: { id: 1, name: 'D', email: 'd@example.com' } });
      if (url.endsWith('/bars')) return json({ data: [{ id: 2, slug: 'bar', name: 'Bar' }] });
      // Zucca (900) is on the shelf but beyond the page of ingredients the app loads
      if (url.includes('/ingredients?')) {
        return json({ data: [bottle(10, 'Bourbon', true), bottle(20, 'Campari', false)] });
      }
      return json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  async function renderLive() {
    localStorage.setItem(
      'cocktaillab_session_v1',
      JSON.stringify({ mode: 'live', apiUrl: '/api', token: 'tok', barId: 2, unit: 'oz' })
    );
    const hook = renderHook(() => useBar(), { wrapper: BarProvider });
    await waitFor(() => expect(hook.result.current.ingredients).toHaveLength(2));
    return hook;
  }

  const photo = () => new File(['x'], 'shelf.jpg', { type: 'image/jpeg' });

  it('keeps a stocked bottle that is missing from the loaded ingredient page', async () => {
    const { result } = await renderLive();

    let res;
    await act(async () => {
      res = await result.current.scanShelfPhoto(photo());
    });

    expect(removed).toEqual([[20]]);
    expect(res).toMatchObject({
      matched: [
        { id: 20, alreadyInShelf: false },
        { id: 900, alreadyInShelf: true },
      ],
    });
  });

  it('shows an app-wide error when an unconfirmed bottle cannot be removed', async () => {
    failRemovals = true;
    const { result } = await renderLive();

    let err: unknown;
    await act(async () => {
      err = await result.current.scanShelfPhoto(photo()).catch((e) => e);
    });

    expect((err as Error).message).toMatch(/could not be removed: Campari/);
    expect(result.current.error).toBe((err as Error).message);
    expect(result.current.ingredients.find((i) => i.id === 20)?.in_bar_shelf).toBe(true);
  });
});
