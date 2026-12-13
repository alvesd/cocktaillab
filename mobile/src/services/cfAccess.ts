import * as SecureStore from 'expo-secure-store';

const CF_CLIENT_ID_KEY = 'cf_access_client_id';
const CF_CLIENT_SECRET_KEY = 'cf_access_client_secret';

export const CF_ACCESS_BLOCKED_MESSAGE =
  'This server is protected by Cloudflare Access. Add a Cloudflare Access service token ' +
  '(client ID and secret) to connect.';

export interface CfAccessCredentials {
  clientId: string;
  clientSecret: string;
}

// Cloudflare Access service token for servers gated by Zero Trust. Bound to
// the server (not the user session), so signOut() leaves it in place.
export async function getCfAccessCredentials(): Promise<CfAccessCredentials | null> {
  try {
    const [clientId, clientSecret] = await Promise.all([
      SecureStore.getItemAsync(CF_CLIENT_ID_KEY),
      SecureStore.getItemAsync(CF_CLIENT_SECRET_KEY),
    ]);
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  } catch (e) {
    console.warn('[CfAccess] Failed to read Cloudflare Access credentials:', e);
    return null;
  }
}

export async function setCfAccessCredentials(clientId: string, clientSecret: string): Promise<void> {
  const id = clientId.trim();
  const secret = clientSecret.trim();
  if (!id || !secret) {
    throw new Error('Both the Cloudflare Access client ID and client secret are required');
  }
  await SecureStore.setItemAsync(CF_CLIENT_ID_KEY, id);
  await SecureStore.setItemAsync(CF_CLIENT_SECRET_KEY, secret);
}

export async function clearCfAccessCredentials(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(CF_CLIENT_ID_KEY);
  } catch {
    // ignore if absent or unavailable on web
  }
  try {
    await SecureStore.deleteItemAsync(CF_CLIENT_SECRET_KEY);
  } catch {
    // ignore if absent or unavailable on web
  }
}

export async function getCfAccessHeaders(): Promise<Record<string, string>> {
  const creds = await getCfAccessCredentials();
  if (!creds) return {};
  return {
    'CF-Access-Client-Id': creds.clientId,
    'CF-Access-Client-Secret': creds.clientSecret,
  };
}

// Access answers an unauthenticated request with a 302 to its login page. The
// HTTP client follows it, so what comes back is a 200 HTML page from
// <team>.cloudflareaccess.com rather than an error status.
export function isCfAccessLoginUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /\.cloudflareaccess\.com\//i.test(url) || url.includes('/cdn-cgi/access/login');
}

export class CfAccessBlockedError extends Error {
  constructor() {
    super(CF_ACCESS_BLOCKED_MESSAGE);
    this.name = 'CfAccessBlockedError';
  }
}
