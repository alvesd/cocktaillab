import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SettingsScreen } from './SettingsScreen';
import { useMobileBar } from '../context/MobileBarContext';
import { mockSecureStoreMap } from '../test/setup';

jest.mock('../context/MobileBarContext', () => ({
  DEFAULT_LAN_URL: 'http://192.168.5.25:3100/api',
  useMobileBar: jest.fn(),
}));

const mockedUseMobileBar = useMobileBar as jest.Mock;

describe('SettingsScreen', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
  });

  it('validates missing credentials and submits LAN sign-in when signed out', async () => {
    const signIn = jest.fn().mockResolvedValue(undefined);
    mockedUseMobileBar.mockReturnValue({
      isAuthenticated: false,
      apiUrl: 'http://192.168.5.25:3100/api',
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: '',
      activeTransport: 'lan',
      remoteSyncNotice: null,
      user: null,
      bars: [],
      activeBar: { id: 1, name: 'Wigwam', slug: 'wigwam', subtitle: null, description: null, is_public: true },
      unit: 'oz',
      isLoading: false,
      error: null,
      cfConfigured: false,
      cfClientId: '',
      saveCfAccessCredentials: jest.fn(),
      clearCfAccessCredentials: jest.fn(),
      updateConnectionUrls: jest.fn(),
      syncRemoteConfigFromLan: jest.fn(),
      setUnit: jest.fn(),
      setActiveBarId: jest.fn(),
      signIn,
      signOut: jest.fn(),
    });

    const { getByText, getByPlaceholderText } = render(<SettingsScreen />);

    fireEvent.press(getByText('Sign In & Sync Bar'));
    expect(Alert.alert).toHaveBeenCalledWith(
      'Missing Credentials',
      'Enter your Bar Assistant email and password.'
    );
    expect(signIn).not.toHaveBeenCalled();

    fireEvent.changeText(getByPlaceholderText('you@example.com'), 'darrin@example.com');
    fireEvent.changeText(getByPlaceholderText('Bar Assistant password'), 'topsecret');
    fireEvent.press(getByText('Sign In & Sync Bar'));

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith(
        'http://192.168.5.25:3100/api',
        '',
        'darrin@example.com',
        'topsecret'
      );
    });
  });

  it('displays LAN badge, runs Sync Remote Config from LAN with result messages, and updates preferred units when signed in', async () => {
    mockSecureStoreMap.set('cf_access_client_id', 'client-id-1');
    mockSecureStoreMap.set('cf_access_client_secret', 'client-secret-1');

    const setUnit = jest.fn();
    const syncRemoteConfigFromLan = jest
      .fn()
      .mockResolvedValueOnce({
        synced: false,
        message: 'Server returned 404 — redeploy cocktaillab-frontend.',
      })
      .mockResolvedValueOnce({
        synced: true,
        message: 'Synced remote access & Cloudflare token (https://bar.alves.us/api).',
      });

    mockedUseMobileBar.mockReturnValue({
      isAuthenticated: true,
      apiUrl: 'http://192.168.5.25:3100/api',
      lanUrl: 'http://192.168.5.25:3100/api',
      remoteUrl: 'https://bar.alves.us/api',
      activeTransport: 'lan',
      remoteSyncNotice: null,
      user: { id: 1, name: 'Darrin', email: 'darrin@example.com' },
      bars: [
        { id: 1, name: 'Wigwam', slug: 'wigwam', subtitle: null, description: null, is_public: true },
        { id: 2, name: 'Gramercy', slug: 'gramercy', subtitle: null, description: null, is_public: true },
      ],
      activeBar: { id: 2, name: 'Gramercy', slug: 'gramercy', subtitle: null, description: null, is_public: true },
      unit: 'oz',
      isLoading: false,
      error: null,
      cfConfigured: true,
      cfClientId: 'client-id-1',
      saveCfAccessCredentials: jest.fn(),
      clearCfAccessCredentials: jest.fn(),
      updateConnectionUrls: jest.fn(),
      syncRemoteConfigFromLan,
      setUnit,
      setActiveBarId: jest.fn(),
      signIn: jest.fn(),
      signOut: jest.fn(),
    });

    const { getByText, findByText } = render(<SettingsScreen />);
    expect(getByText('Local Wi-Fi')).toBeTruthy();

    fireEvent.press(getByText('Sync Remote Config from LAN'));
    expect(
      await findByText('Server returned 404 — redeploy cocktaillab-frontend.')
    ).toBeTruthy();

    fireEvent.press(getByText('Sync Remote Config from LAN'));
    expect(
      await findByText('Synced remote access & Cloudflare token (https://bar.alves.us/api).')
    ).toBeTruthy();

    fireEvent.press(getByText('ML'));
    expect(setUnit).toHaveBeenCalledWith('ml');
  });
});
