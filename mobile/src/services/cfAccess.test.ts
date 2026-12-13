import {
  clearCfAccessCredentials,
  getCfAccessCredentials,
  getCfAccessHeaders,
  isCfAccessLoginUrl,
  isLanUrl,
  isSameHttpsOrigin,
  normalizeApiUrl,
  setCfAccessCredentials,
} from './cfAccess';
import { mockSecureStoreMap } from '../test/setup';

describe('cfAccess helpers', () => {
  describe('isLanUrl', () => {
    it('returns true for http URLs, localhost, .local, and RFC1918/loopback ranges', () => {
      expect(isLanUrl('http://bar.alves.us/api')).toBe(true);
      expect(isLanUrl('https://localhost:8000/api')).toBe(true);
      expect(isLanUrl('cocktails.local/api')).toBe(true);
      expect(isLanUrl('127.0.0.1:8000')).toBe(true);
      expect(isLanUrl('https://10.0.0.50/api')).toBe(true);
      expect(isLanUrl('https://192.168.5.25:3100/api')).toBe(true);
      expect(isLanUrl('https://172.16.0.10/api')).toBe(true);
      expect(isLanUrl('https://172.31.255.254/api')).toBe(true);
    });

    it('returns false for public https domains, out-of-range 172.x, and empty inputs', () => {
      expect(isLanUrl('https://bar.alves.us/api')).toBe(false);
      expect(isLanUrl('https://172.32.0.1/api')).toBe(false);
      expect(isLanUrl('https://172.15.0.1/api')).toBe(false);
      expect(isLanUrl('')).toBe(false);
      expect(isLanUrl(null)).toBe(false);
    });
  });

  describe('normalizeApiUrl', () => {
    it('adds http:// for private hosts and explicit ports, https:// for public domains, and appends /api once', () => {
      expect(normalizeApiUrl('192.168.5.25:3100')).toBe('http://192.168.5.25:3100/api');
      expect(normalizeApiUrl('192.168.5.25:3100/api/')).toBe('http://192.168.5.25:3100/api');
      expect(normalizeApiUrl('cocktails.local')).toBe('http://cocktails.local/api');
      expect(normalizeApiUrl('bar.alves.us')).toBe('https://bar.alves.us/api');
      expect(normalizeApiUrl('https://bar.alves.us/api///')).toBe('https://bar.alves.us/api');
      expect(normalizeApiUrl('  ')).toBe('');
    });
  });

  describe('isSameHttpsOrigin', () => {
    it('matches exact HTTPS origin case-insensitively and rejects http or different hosts', () => {
      expect(
        isSameHttpsOrigin(
          'https://BAR.ALVES.US/api/images/12/thumb',
          'https://bar.alves.us/api'
        )
      ).toBe(true);
      expect(
        isSameHttpsOrigin('http://bar.alves.us/api/images/12', 'https://bar.alves.us/api')
      ).toBe(false);
      expect(
        isSameHttpsOrigin('https://menu.alves.us/api/images/12', 'https://bar.alves.us/api')
      ).toBe(false);
      expect(isSameHttpsOrigin(null, 'https://bar.alves.us/api')).toBe(false);
    });
  });

  describe('isCfAccessLoginUrl', () => {
    it('detects Cloudflare Access redirect and login URLs', () => {
      expect(isCfAccessLoginUrl('https://darrin.cloudflareaccess.com/cdn-cgi/access/login')).toBe(
        true
      );
      expect(isCfAccessLoginUrl('https://bar.alves.us/cdn-cgi/access/login?kid=1')).toBe(true);
      expect(isCfAccessLoginUrl('https://bar.alves.us/api/cocktails')).toBe(false);
      expect(isCfAccessLoginUrl(undefined)).toBe(false);
    });
  });

  describe('SecureStore credential helpers', () => {
    it('trims, stores, reads headers, validates non-empty, and clears credentials', async () => {
      expect(await getCfAccessCredentials()).toBeNull();
      expect(await getCfAccessHeaders()).toEqual({});

      await expect(setCfAccessCredentials('  ', 'secret')).rejects.toThrow(
        'Both the Cloudflare Access client ID and client secret are required'
      );

      await setCfAccessCredentials('  id-abc.access  ', '  secret-xyz  ');
      expect(mockSecureStoreMap.get('cf_access_client_id')).toBe('id-abc.access');
      expect(mockSecureStoreMap.get('cf_access_client_secret')).toBe('secret-xyz');

      expect(await getCfAccessCredentials()).toEqual({
        clientId: 'id-abc.access',
        clientSecret: 'secret-xyz',
      });
      expect(await getCfAccessHeaders()).toEqual({
        'CF-Access-Client-Id': 'id-abc.access',
        'CF-Access-Client-Secret': 'secret-xyz',
      });

      await clearCfAccessCredentials();
      expect(await getCfAccessCredentials()).toBeNull();
      expect(await getCfAccessHeaders()).toEqual({});
    });
  });
});
