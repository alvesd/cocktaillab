import { MobileBarAssistantClient } from './client';
import { CfAccessBlockedError, setCfAccessCredentials } from '../services/cfAccess';

interface MockFetchResponseInit {
  ok?: boolean;
  status?: number;
  url?: string;
  headers?: Record<string, string>;
  jsonData?: unknown;
  textData?: string;
}

function makeResponse({
  ok = true,
  status = 200,
  url = 'http://192.168.5.25:3100/api/cocktails',
  headers = { 'content-type': 'application/json' },
  jsonData = { data: [] },
  textData = '',
}: MockFetchResponseInit) {
  const lowerHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    ok,
    status,
    url,
    headers: {
      get: (name: string) => lowerHeaders[name.toLowerCase()] ?? null,
    },
    json: async () => {
      if (jsonData instanceof Error) throw jsonData;
      return jsonData;
    },
    text: async () => textData,
  } as unknown as Response;
}

function getFormDataEntries(body: unknown): Array<[string, unknown]> {
  if (!body || typeof body !== 'object') return [];
  const rnForm = body as { _parts?: Array<[string, unknown]> };
  if (Array.isArray(rnForm._parts)) {
    return rnForm._parts;
  }
  const webForm = body as FormData;
  if (typeof webForm.entries === 'function') {
    return Array.from(webForm.entries());
  }
  return [];
}

describe('MobileBarAssistantClient', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    MobileBarAssistantClient.onCfAccessBlocked(null);
  });

  it('tries LAN first without CF headers, fails over to Remote HTTPS with CF headers, and respects LAN cooldown', async () => {
    await setCfAccessCredentials('client-id-1', 'client-secret-1');
    const onTransportChange = jest.fn();

    fetchMock
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce(
        makeResponse({
          url: 'https://bar.alves.us/api/bars',
          jsonData: { data: [{ id: 1, name: 'Wigwam' }] },
        })
      )
      .mockResolvedValueOnce(
        makeResponse({
          url: 'https://bar.alves.us/api/profile',
          jsonData: { data: { id: 1, name: 'Darrin', email: 'd@example.com' } },
        })
      )
      .mockResolvedValueOnce(
        makeResponse({
          url: 'http://192.168.5.25:3100/api/profile',
          jsonData: { data: { id: 1, name: 'Darrin', email: 'd@example.com' } },
        })
      );

    const client = new MobileBarAssistantClient({
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: 'https://bar.alves.us/api',
      token: 'tok-abc',
      barId: 1,
      onTransportChange,
    });

    const bars = await client.getBars();
    expect(bars).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // 1st attempt: LAN, no CF headers
    const [lanUrlCall, lanInit] = fetchMock.mock.calls[0];
    expect(lanUrlCall).toBe('http://192.168.5.25:3100/api/bars');
    expect(lanInit.headers['CF-Access-Client-Id']).toBeUndefined();
    expect(lanInit.headers['CF-Access-Client-Secret']).toBeUndefined();

    // 2nd attempt: Remote HTTPS with CF headers
    const [remoteUrlCall, remoteInit] = fetchMock.mock.calls[1];
    expect(remoteUrlCall).toBe('https://bar.alves.us/api/bars');
    expect(remoteInit.headers['CF-Access-Client-Id']).toBe('client-id-1');
    expect(remoteInit.headers['CF-Access-Client-Secret']).toBe('client-secret-1');
    expect(onTransportChange).toHaveBeenCalledWith('remote', 'https://bar.alves.us/api');

    // During cooldown, LAN is skipped and Remote is called directly
    await client.getProfile();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toBe('https://bar.alves.us/api/profile');

    // After resetLanCooldown(), LAN is probed again and switches transport back
    client.resetLanCooldown();
    await client.getProfile();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[3][0]).toBe('http://192.168.5.25:3100/api/profile');
    expect(onTransportChange).toHaveBeenLastCalledWith('lan', 'http://192.168.5.25:3100/api');
  });

  it('throws immediately without failing over on Cloudflare Access block (redirect, header, or HTML)', async () => {
    const blockedSpy = jest.fn();
    MobileBarAssistantClient.onCfAccessBlocked(blockedSpy);

    const client = new MobileBarAssistantClient({
      lanUrl: '',
      remoteUrl: 'https://bar.alves.us/api',
      token: null,
      barId: null,
    });

    fetchMock.mockResolvedValueOnce(
      makeResponse({
        status: 302,
        ok: false,
        url: 'https://darrin.cloudflareaccess.com/cdn-cgi/access/login',
      })
    );
    await expect(client.getProfile()).rejects.toBeInstanceOf(CfAccessBlockedError);

    fetchMock.mockResolvedValueOnce(
      makeResponse({
        status: 401,
        ok: false,
        headers: { 'www-authenticate': 'Cloudflare-Access' },
      })
    );
    await expect(client.getProfile()).rejects.toBeInstanceOf(CfAccessBlockedError);

    fetchMock.mockResolvedValueOnce(
      makeResponse({
        status: 200,
        ok: true,
        url: 'https://bar.alves.us/api/profile',
        headers: { 'content-type': 'text/html; charset=utf-8' },
        textData: '<html><title>Sign in · Cloudflare Access</title><a href="/cdn-cgi/access/login">Login</a></html>',
      })
    );
    await expect(client.getProfile()).rejects.toBeInstanceOf(CfAccessBlockedError);
    expect(blockedSpy).toHaveBeenCalledTimes(3);
  });

  it('surfaces HTTP validation, 413, and 504 errors directly without failover', async () => {
    const client = new MobileBarAssistantClient({
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: 'https://bar.alves.us/api',
      token: 'tok-1',
      barId: 2,
    });

    fetchMock.mockResolvedValueOnce(
      makeResponse({
        ok: false,
        status: 422,
        jsonData: {
          message: 'Validation failed',
          errors: { 'images.0': ['The images.0 must be an image.'] },
        },
      })
    );
    await expect(client.getCocktails()).rejects.toThrow(
      'HTTP 422: The images.0 must be an image.'
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(makeResponse({ ok: false, status: 413, jsonData: null }));
    await expect(client.getCocktails()).rejects.toThrow(
      'HTTP 413: Photo is too large for the server upload limit.'
    );

    fetchMock.mockResolvedValueOnce(makeResponse({ ok: false, status: 504, jsonData: null }));
    await expect(client.getCocktails()).rejects.toThrow(
      'HTTP 504: AI shelf scan timed out on the server — try again.'
    );
  });

  it('handles every fetchRemoteConfigFromLan status cleanly', async () => {
    const client = new MobileBarAssistantClient({
      lanUrl: '',
      remoteUrl: '',
      token: null,
      barId: null,
    });

    expect((await client.fetchRemoteConfigFromLan()).status).toBe('no_lan_url');

    client.updateConfig({ lanUrl: 'http://192.168.5.25:3100/api' });
    expect((await client.fetchRemoteConfigFromLan()).status).toBe('not_authenticated');

    client.updateConfig({ token: 'tok-abc' });

    fetchMock.mockResolvedValueOnce(makeResponse({ ok: false, status: 404, jsonData: null }));
    expect(await client.fetchRemoteConfigFromLan()).toMatchObject({
      status: 'not_found',
      httpStatus: 404,
    });

    fetchMock.mockResolvedValueOnce(makeResponse({ ok: true, status: 204, jsonData: null }));
    expect(await client.fetchRemoteConfigFromLan()).toMatchObject({
      status: 'not_configured',
      httpStatus: 204,
    });

    fetchMock.mockResolvedValueOnce(makeResponse({ ok: false, status: 403, jsonData: null }));
    expect(await client.fetchRemoteConfigFromLan()).toMatchObject({
      status: 'forbidden',
      httpStatus: 403,
    });

    fetchMock.mockResolvedValueOnce(makeResponse({ ok: false, status: 401, jsonData: null }));
    expect(await client.fetchRemoteConfigFromLan()).toMatchObject({
      status: 'unauthorized',
      httpStatus: 401,
    });

    fetchMock.mockResolvedValueOnce(
      makeResponse({
        ok: true,
        status: 200,
        jsonData: { data: { remote_url: 'http://192.168.5.25:3100/api' } },
      })
    );
    expect((await client.fetchRemoteConfigFromLan()).status).toBe('invalid_payload');

    fetchMock.mockRejectedValueOnce(new Error('Network request failed'));
    expect((await client.fetchRemoteConfigFromLan()).status).toBe('network_error');

    fetchMock.mockResolvedValueOnce(
      makeResponse({
        ok: true,
        status: 200,
        jsonData: {
          data: {
            remote_url: 'bar.alves.us',
            cf_client_id: ' id-1 ',
            cf_client_secret: ' sec-1 ',
          },
        },
      })
    );
    expect(await client.fetchRemoteConfigFromLan()).toEqual({
      status: 'ok',
      config: {
        remoteUrl: 'https://bar.alves.us/api',
        cfClientId: 'id-1',
        cfClientSecret: 'sec-1',
      },
    });

    fetchMock.mockResolvedValueOnce(
      makeResponse({
        ok: true,
        status: 200,
        jsonData: {
          remote_url: 'https://bar.alves.us/api/',
          cf_access_client_id: 'id-2',
          cf_access_client_secret: 'sec-2',
        },
      })
    );
    expect(await client.fetchRemoteConfigFromLan()).toEqual({
      status: 'ok',
      config: {
        remoteUrl: 'https://bar.alves.us/api',
        cfClientId: 'id-2',
        cfClientSecret: 'sec-2',
      },
    });
  });

  it('normalizes HEIC to JPEG, preserves PNG/WebP, requires barId, and sends dry_run=1 in scanShelfFromPhotoUri', async () => {
    const client = new MobileBarAssistantClient({
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: '',
      token: 'tok-1',
      barId: null,
    });

    await expect(client.scanShelfFromPhotoUri('file:///tmp/photo.heic')).rejects.toThrow(
      'No active bar selected'
    );

    client.updateConfig({ barId: 2 });

    fetchMock
      .mockResolvedValueOnce(
        makeResponse({
          jsonData: {
            data: {
              stocked: [{ id: 11, name: 'Amaro Nonino' }],
              unmatched: ['Mystery Flask'],
            },
          },
        })
      )
      .mockResolvedValueOnce(
        makeResponse({
          jsonData: {
            data: { matched: [{ id: 12, name: 'Campari', confidence: 0.94 }], unmatched: [] },
          },
        })
      );

    const appendSpy = jest.spyOn(FormData.prototype, 'append');
    try {
      const resHeic = await client.scanShelfFromPhotoUri('file:///tmp/IMG_001.HEIC?foo=1', {
        fileName: 'IMG_001.HEIC',
        mimeType: 'image/heic',
      });
      expect(resHeic).toEqual({
        matched: [{ id: 11, name: 'Amaro Nonino' }],
        unmatched: ['Mystery Flask'],
      });

      const [, heicInit] = fetchMock.mock.calls[0];
      expect(heicInit.headers['Bar-Assistant-Bar-Id']).toBe('2');
      expect(appendSpy).toHaveBeenNthCalledWith(1, 'images[]', {
        uri: 'file:///tmp/IMG_001.HEIC?foo=1',
        name: 'IMG_001.jpg',
        type: 'image/jpeg',
      });
      expect(appendSpy).toHaveBeenNthCalledWith(2, 'dry_run', '1');

      const resPng = await client.scanShelfFromPhotoUri('file:///tmp/photo.png', {
        fileName: 'photo.png',
        mimeType: 'image/png',
      });
      expect(resPng).toEqual({
        matched: [{ id: 12, name: 'Campari', confidence: 0.94 }],
        unmatched: [],
      });
      expect(appendSpy).toHaveBeenNthCalledWith(3, 'images[]', {
        uri: 'file:///tmp/photo.png',
        name: 'photo.png',
        type: 'image/png',
      });
    } finally {
      appendSpy.mockRestore();
    }
  });

  it('creates an ingredient scoped to the active bar via POST /ingredients', async () => {
    fetchMock.mockResolvedValueOnce(
      makeResponse({
        status: 201,
        jsonData: {
          data: {
            id: 301,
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
      })
    );

    const client = new MobileBarAssistantClient({
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: '',
      token: 'tok-1',
      barId: 2,
    });

    const created = await client.createIngredient({ name: 'Forthave Red' });
    expect(created.id).toBe(301);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://192.168.5.25:3100/api/ingredients');
    expect(init.method).toBe('POST');
    expect(init.headers['Bar-Assistant-Bar-Id']).toBe('2');
    expect(init.body).toBe(JSON.stringify({ name: 'Forthave Red' }));
  });

  it('reads every page of the bar shelf', async () => {
    const firstPage = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, name: `Bottle ${i + 1}` }));
    fetchMock
      .mockResolvedValueOnce(makeResponse({ jsonData: { data: firstPage } }))
      .mockResolvedValueOnce(makeResponse({ jsonData: { data: [{ id: 501, name: 'Campari' }] } }));

    const client = new MobileBarAssistantClient({
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: '',
      token: 'tok-1',
      barId: 2,
    });

    const shelf = await client.getBarShelf(2);
    expect(shelf).toHaveLength(501);
    expect(fetchMock.mock.calls[1][0]).toBe(
      'http://192.168.5.25:3100/api/bars/2/inventory/ingredients?per_page=500&page=2'
    );
  });

  it('never resends a shelf scan over the other connection', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    const client = new MobileBarAssistantClient({
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: 'https://bar.example.com/api',
      token: 'tok-1',
      barId: 2,
    });

    await expect(client.scanShelfFromPhotoUri('file:///tmp/photo.jpg')).rejects.toThrow(
      'Network request failed'
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails a shelf scan whose response body is unreadable', async () => {
    fetchMock.mockResolvedValueOnce(makeResponse({ jsonData: null }));
    const client = new MobileBarAssistantClient({
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: '',
      token: 'tok-1',
      barId: 2,
    });

    await expect(client.scanShelfFromPhotoUri('file:///tmp/photo.jpg')).rejects.toThrow(
      'unreadable response'
    );
  });
});
