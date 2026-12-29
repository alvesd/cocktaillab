import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BarAssistantClient, BarAssistantError } from './client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('BarAssistantClient', () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('attaches Accept, Bearer token, and Bar-Assistant-Bar-Id on bar-scoped endpoints', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [] }));

    const client = new BarAssistantClient({
      baseUrl: 'https://bar.alves.us/api/',
      token: 'tok-123',
      barId: 2,
    });

    await client.getCocktails({ perPage: 25, barShelfOnly: true, search: 'negroni' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(
      'https://bar.alves.us/api/cocktails?per_page=25&include=images%2Ctags%2Cglass%2Cmethod%2Cingredients.ingredient%2Cratings&filter%5Bbar_shelf%5D=true&filter%5Bname%5D=negroni'
    );
    const headers = init?.headers as Headers;
    expect(headers.get('Accept')).toBe('application/json');
    expect(headers.get('Authorization')).toBe('Bearer tok-123');
    expect(headers.get('Bar-Assistant-Bar-Id')).toBe('2');
  });

  it('omits Bar-Assistant-Bar-Id on endpoints with includeBarHeader: false', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ data: { token: 'new-token' } }))
      .mockResolvedValueOnce(jsonResponse({ data: { id: 1, name: 'Host', email: 'h@example.com' } }))
      .mockResolvedValueOnce(jsonResponse({ data: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const client = new BarAssistantClient({
      baseUrl: '/api',
      token: 'tok-123',
      barId: 2,
    });

    await client.login('host@example.com', 'secret');
    await client.getProfile();
    await client.getBars();
    await client.batchAddToBarShelf(2, [10, 11]);
    await client.batchRemoveFromBarShelf(2, [12]);

    for (const [, init] of fetchMock.mock.calls) {
      const headers = init?.headers as Headers;
      expect(headers.has('Bar-Assistant-Bar-Id')).toBe(false);
    }

    expect(String(fetchMock.mock.calls[3][0])).toBe('/api/bars/2/inventory/ingredients/batch-store');
    expect(fetchMock.mock.calls[3][1]?.body).toBe(JSON.stringify({ ingredients: [10, 11] }));
    expect(String(fetchMock.mock.calls[4][0])).toBe('/api/bars/2/inventory/ingredients/batch-delete');
    expect(fetchMock.mock.calls[4][1]?.body).toBe(JSON.stringify({ ingredients: [12] }));
  });

  it('calls /ingredients without unsupported tasteDescriptors include', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [] }));

    const client = new BarAssistantClient({
      baseUrl: '/api',
      token: 'tok-123',
      barId: 2,
    });

    await client.getIngredients(150);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('/api/ingredients?per_page=150&include=images');
    expect(String(url)).not.toContain('tasteDescriptors');
    expect((init?.headers as Headers).get('Bar-Assistant-Bar-Id')).toBe('2');
  });

  it('sends FormData with images[] and dry_run=1 for scanShelfFromPhoto and normalizes payload shapes', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            stocked: [{ id: 7, name: 'Campari', slug: 'campari' }],
            unmatched: ['Mystery Bitters'],
          },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            matched: [{ id: 8, name: 'Chartreuse', confidence: 0.91 }],
            unmatched: [],
          },
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          ingredients: [{ id: 9, name: 'Rye Whiskey' }],
        })
      );

    const client = new BarAssistantClient({
      baseUrl: '/api',
      token: 'tok-123',
      barId: 1,
    });

    const file = new File(['img-bytes'], 'shelf.jpg', { type: 'image/jpeg' });
    const res1 = await client.scanShelfFromPhoto(file);
    const res2 = await client.scanShelfFromPhoto(file);
    const res3 = await client.scanShelfFromPhoto(file);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('/api/generate/shelf-from-photo');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(FormData);
    const body = init?.body as FormData;
    expect(body.get('dry_run')).toBe('1');
    expect(body.get('images[]')).toBe(file);
    const headers = init?.headers as Headers;
    expect(headers.has('Content-Type')).toBe(false);

    expect(res1).toEqual({
      matched: [{ id: 7, name: 'Campari', slug: 'campari', confidence: undefined }],
      unmatched: ['Mystery Bitters'],
    });
    expect(res2).toEqual({
      matched: [{ id: 8, name: 'Chartreuse', slug: undefined, confidence: 0.91 }],
      unmatched: [],
    });
    expect(res3).toEqual({
      matched: [{ id: 9, name: 'Rye Whiskey', slug: undefined, confidence: undefined }],
      unmatched: [],
    });
  });

  it('sends deleteIngredient and shopping list batch requests with expected payloads', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const client = new BarAssistantClient({
      baseUrl: '/api',
      token: 'tok-123',
      barId: 3,
    });

    await expect(client.deleteIngredient(42)).resolves.toBeUndefined();
    await client.batchAddShoppingList(9, [42]);
    await client.batchRemoveShoppingList(9, [42]);

    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/ingredients/42');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE');
    expect((fetchMock.mock.calls[0][1]?.headers as Headers).get('Bar-Assistant-Bar-Id')).toBe('3');

    expect(String(fetchMock.mock.calls[1][0])).toBe('/api/members/9/shopping-list/batch-store');
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ ingredients: [42] }));
    expect(String(fetchMock.mock.calls[2][0])).toBe('/api/members/9/shopping-list/batch-delete');
    expect(fetchMock.mock.calls[2][1]?.body).toBe(JSON.stringify({ ingredients: [42] }));
  });

  it('throws BarAssistantError with status and API error message on non-2xx responses', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: 'Invalid credentials' }, 401))
      .mockResolvedValueOnce(jsonResponse({ error: 'Gemini quota exceeded' }, 429))
      .mockResolvedValueOnce(new Response('not json', { status: 502 }));

    const client = new BarAssistantClient({
      baseUrl: '/api',
      token: null,
      barId: null,
    });

    await expect(client.getServerVersion()).rejects.toMatchObject({
      name: 'BarAssistantError',
      status: 401,
      message: 'Invalid credentials',
    });

    await expect(client.getServerVersion()).rejects.toMatchObject({
      name: 'BarAssistantError',
      status: 429,
      message: 'Gemini quota exceeded',
    });

    try {
      await client.getServerVersion();
      expect.unreachable('Expected third request to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(BarAssistantError);
      expect((err as BarAssistantError).status).toBe(502);
      expect((err as BarAssistantError).message).toBe('Bar Assistant API error (502)');
    }
  });

  it('normalizes CocktailResource objects into numeric IDs in getCollections and createCollection', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [
            {
              id: 7,
              name: 'House Favorites',
              description: null,
              is_bar_shared: true,
              cocktails: [
                { id: 5, name: 'Negroni' },
                { id: 9, name: 'Sazerac' },
              ],
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            id: 8,
            name: 'Empty Flight',
            description: 'Tasting flight',
            is_bar_shared: false,
            cocktails: [],
          },
        })
      );

    const client = new BarAssistantClient({
      baseUrl: '/api',
      token: 'tok-123',
      barId: 2,
    });

    await expect(client.getCollections()).resolves.toEqual([
      {
        id: 7,
        name: 'House Favorites',
        description: null,
        is_bar_shared: true,
        cocktails: [5, 9],
      },
    ]);

    await expect(
      client.createCollection({ name: 'Empty Flight', description: 'Tasting flight' })
    ).resolves.toEqual({
      id: 8,
      name: 'Empty Flight',
      description: 'Tasting flight',
      is_bar_shared: false,
      cocktails: [],
    });
  });

  it('reads every page of the bar shelf', async () => {
    const firstPage = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, name: `Bottle ${i + 1}` }));
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ data: firstPage }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ id: 501, name: 'Campari' }] }));

    const client = new BarAssistantClient({ baseUrl: '/api', token: 'tok-123', barId: 2 });

    const shelf = await client.getBarShelf(2);
    expect(shelf).toHaveLength(501);
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      '/api/bars/2/inventory/ingredients?per_page=500&page=2'
    );
  });

  it('fails a shelf scan whose response body is unreadable', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"data":', { status: 200 }));
    const client = new BarAssistantClient({ baseUrl: '/api', token: 'tok-123', barId: 2 });

    await expect(client.scanShelfFromPhoto(new File(['x'], 'shelf.jpg'))).rejects.toThrow(
      'unreadable response'
    );
  });
});
