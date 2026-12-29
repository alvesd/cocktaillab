import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { MobileBarProvider, useMobileBar } from './MobileBarContext';
import { mockSecureStoreMap } from '../test/setup';

function makeJsonResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    url: 'http://192.168.5.25:3100/api',
    headers: {
      get: (h: string) => (h.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => data,
    text: async () => JSON.stringify(data),
  } as unknown as Response;
}

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <MobileBarProvider>{children}</MobileBarProvider>
);

describe('MobileBarContext', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/login')) {
        return makeJsonResponse({ data: { token: 'user-tok-123' } });
      }
      if (url.endsWith('/profile')) {
        return makeJsonResponse({ data: { id: 1, name: 'Darrin', email: 'd@example.com' } });
      }
      if (url.endsWith('/bars')) {
        return makeJsonResponse({
          data: [
            {
              id: 2,
              slug: 'gramercy',
              name: 'Gramercy',
              subtitle: null,
              description: null,
              is_public: true,
            },
          ],
        });
      }
      if (url.endsWith('/server/remote-config')) {
        return makeJsonResponse({
          data: {
            remote_url: 'https://bar.alves.us/api',
            cf_client_id: 'cf-id-sync',
            cf_client_secret: 'cf-secret-sync',
          },
        });
      }
      if (url.includes('/stats/totals')) {
        return makeJsonResponse({
          data: {
            total_cocktails: 10,
            total_ingredients: 2,
            total_bar_shelf_ingredients: 1,
            total_bar_shelf_cocktails: 3,
            total_favorited_cocktails: 1,
          },
        });
      }
      if (url.includes('/cocktails')) {
        return makeJsonResponse({ data: [] });
      }
      if (url.endsWith('/ingredients') && url.includes('/api/ingredients')) {
        return makeJsonResponse(
          {
            data: {
              id: 305,
              slug: 'forthave-red',
              name: 'Forthave Red',
              strength: 0,
              description: null,
              origin: null,
              color: null,
              in_bar_shelf: false,
              in_shopping_list: false,
            },
          },
          201
        );
      }
      if (url.includes('/ingredients?')) {
        return makeJsonResponse({
          data: [
            {
              id: 10,
              slug: 'bourbon',
              name: 'Bourbon',
              strength: 45,
              description: null,
              origin: 'USA',
              color: null,
              in_bar_shelf: true,
              in_shopping_list: false,
            },
            {
              id: 20,
              slug: 'chartreuse',
              name: 'Green Chartreuse',
              strength: 55,
              description: null,
              origin: 'France',
              color: null,
              in_bar_shelf: false,
              in_shopping_list: false,
            },
          ],
        });
      }
      if (url.includes('/recommend')) {
        return makeJsonResponse({ data: [] });
      }
      if (url.endsWith('/generate/shelf-from-photo')) {
        return makeJsonResponse({
          data: {
            stocked: [
              { id: 10, name: 'Bourbon' },
              { id: 20, name: 'Green Chartreuse' },
            ],
            unmatched: [],
          },
        });
      }
      if (url.includes('/inventory/ingredients/batch-')) {
        return makeJsonResponse(null, 204);
      }
      return makeJsonResponse({ data: {} });
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('migrates legacy API URL key from SecureStore to LAN URL key on mount', async () => {
    mockSecureStoreMap.set('cocktaillab_mobile_api_url', 'http://192.168.5.25:3100/api');

    const { result } = renderHook(() => useMobileBar(), { wrapper });

    await waitFor(() => {
      expect(mockSecureStoreMap.has('cocktaillab_mobile_api_url')).toBe(false);
    });

    expect(mockSecureStoreMap.get('cocktaillab_mobile_lan_url')).toBe(
      'http://192.168.5.25:3100/api'
    );
    expect(result.current.lanUrl).toBe('http://192.168.5.25:3100/api');
    expect(result.current.remoteUrl).toBe('');
  });

  it('signs in on LAN, auto-syncs remote config + CF token, scopes image headers, rolls back shelf scan, and keeps CF creds on signOut', async () => {
    const { result } = renderHook(() => useMobileBar(), { wrapper });

    await act(async () => {
      await result.current.signIn(
        'http://192.168.5.25:3100/api',
        '',
        'd@example.com',
        'pass123'
      );
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.remoteUrl).toBe('https://bar.alves.us/api');
    expect(result.current.cfConfigured).toBe(true);
    expect(result.current.cfClientId).toBe('cf-id-sync');
    expect(result.current.remoteSyncNotice).toContain('Synced remote access & Cloudflare token');

    // getImageHeaders attaches CF Access headers only for matching HTTPS origin
    expect(result.current.getImageHeaders('https://bar.alves.us/api/images/5/thumb')).toEqual({
      'CF-Access-Client-Id': 'cf-id-sync',
      'CF-Access-Client-Secret': 'cf-secret-sync',
    });
    expect(
      result.current.getImageHeaders('http://192.168.5.25:3100/api/images/5/thumb')
    ).toBeUndefined();
    expect(
      result.current.getImageHeaders('https://evil.example.com/api/images/5/thumb')
    ).toBeUndefined();

    // scanShelfPhoto rolls back newly detected ID [20] immediately, leaving already-stocked 10 intact
    let scanRes;
    await act(async () => {
      scanRes = await result.current.scanShelfPhoto('file:///shelf.jpg', {
        mimeType: 'image/jpeg',
      });
    });

    expect(scanRes).toEqual({
      matched: [
        { id: 10, name: 'Bourbon', alreadyInShelf: true },
        { id: 20, name: 'Green Chartreuse', alreadyInShelf: false },
      ],
      unmatched: [],
    });

    const rollbackCall = fetchMock.mock.calls.find(([u]) =>
      String(u).endsWith('/bars/2/inventory/ingredients/batch-delete')
    );
    expect(rollbackCall).toBeDefined();
    expect(JSON.parse(rollbackCall![1].body)).toEqual({ ingredients: [20] });

    // Confirming adds [20] and creates unmatched 'Forthave Red' -> [20, 305]
    await act(async () => {
      await result.current.addScannedBottlesToShelf([20], ['Forthave Red']);
    });
    const createCall = fetchMock.mock.calls.find(([u]) =>
      String(u).endsWith('/api/ingredients')
    );
    expect(createCall).toBeDefined();
    expect(JSON.parse(createCall![1].body)).toEqual({ name: 'Forthave Red' });

    const confirmCall = fetchMock.mock.calls.find(([u]) =>
      String(u).endsWith('/bars/2/inventory/ingredients/batch-store')
    );
    expect(confirmCall).toBeDefined();
    expect(JSON.parse(confirmCall![1].body)).toEqual({ ingredients: [20, 305] });

    // signOut clears token while keeping Cloudflare Access credentials
    await act(async () => {
      await result.current.signOut();
    });
    expect(result.current.isAuthenticated).toBe(false);
    expect(mockSecureStoreMap.has('cocktaillab_mobile_token')).toBe(false);
    expect(mockSecureStoreMap.get('cf_access_client_id')).toBe('cf-id-sync');
  });

  describe('account editing', () => {
    const signedIn = async () => {
      const { result } = renderHook(() => useMobileBar(), { wrapper });
      await act(async () => {
        await result.current.signIn(
          'http://192.168.5.25:3100/api',
          '',
          'd@example.com',
          'old-secret'
        );
      });
      return result;
    };

    /** Overrides the default server for one path; everything else keeps working. */
    const respond = (path: string, method: string, reply: () => Response) => {
      const fallback = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) =>
        String(input).endsWith(path) && (init?.method ?? 'GET') === method
          ? reply()
          : fallback(input, init)
      );
    };

    it('saves a trimmed profile and shows the refreshed user', async () => {
      const result = await signedIn();
      respond('/profile', 'POST', () => makeJsonResponse(null, 204));
      respond('/profile', 'GET', () =>
        makeJsonResponse({ data: { id: 1, name: 'New Name', email: 'new@example.com' } })
      );

      await act(async () => {
        await result.current.updateProfile({ name: ' New Name ', email: ' new@example.com ' });
      });

      const call = fetchMock.mock.calls.find(
        ([u, init]) => String(u).endsWith('/profile') && init?.method === 'POST'
      );
      expect(JSON.parse(call![1].body)).toEqual({ name: 'New Name', email: 'new@example.com' });
      expect(result.current.user).toEqual({ id: 1, name: 'New Name', email: 'new@example.com' });
    });

    it('swaps in a fresh token after a password change', async () => {
      const result = await signedIn();
      respond('/profile/change-password', 'POST', () => makeJsonResponse(null, 204));
      respond('/auth/login', 'POST', () => makeJsonResponse({ data: { token: 'fresh-tok' } }));

      await act(async () => {
        await result.current.changePassword('old-secret', 'new-secret');
      });

      const logins = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/auth/login'));
      expect(JSON.parse(logins[logins.length - 1][1].body)).toMatchObject({
        email: 'd@example.com',
        password: 'new-secret',
      });
      expect(result.current.isAuthenticated).toBe(true);
      expect(mockSecureStoreMap.get('cocktaillab_mobile_token')).toBe('fresh-tok');
      const last = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
      expect(last[1].headers.Authorization).toBe('Bearer fresh-tok');
    });

    it('keeps the session when the current password is wrong', async () => {
      const result = await signedIn();
      respond('/profile/change-password', 'POST', () => makeJsonResponse({}, 403));

      await act(async () => {
        await expect(
          result.current.changePassword('wrong', 'new-secret')
        ).rejects.toMatchObject({ status: 403 });
      });
      expect(result.current.isAuthenticated).toBe(true);
      expect(mockSecureStoreMap.get('cocktaillab_mobile_token')).toBe('user-tok-123');
    });

    it('signs out with an explanation when automatic sign-in fails', async () => {
      const result = await signedIn();
      respond('/profile/change-password', 'POST', () => makeJsonResponse(null, 204));
      respond('/auth/login', 'POST', () => makeJsonResponse({ message: 'Nope' }, 500));

      await act(async () => {
        await expect(
          result.current.changePassword('old-secret', 'new-secret')
        ).rejects.toThrow('Your password was changed, but automatic sign-in failed.');
      });
      expect(result.current.isAuthenticated).toBe(false);
      expect(mockSecureStoreMap.has('cocktaillab_mobile_token')).toBe(false);
      expect(result.current.error).toMatch(/^Your password was changed/);
    });
  });
});
