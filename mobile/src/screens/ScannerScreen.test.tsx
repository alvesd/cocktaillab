import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Camera from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { ScannerScreen } from './ScannerScreen';
import { useMobileBar } from '../context/MobileBarContext';

jest.mock('../context/MobileBarContext', () => ({
  useMobileBar: jest.fn(),
}));

const mockedUseMobileBar = useMobileBar as jest.Mock;
const mockedUseCameraPermissions = Camera.useCameraPermissions as jest.Mock;
const mockedLaunchLibrary = ImagePicker.launchImageLibraryAsync as jest.Mock;

describe('ScannerScreen', () => {
  beforeEach(() => {
    mockedUseCameraPermissions.mockReturnValue([{ granted: true }, jest.fn()]);
    jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
  });

  it('prompts user to sign in when unauthenticated', () => {
    mockedUseMobileBar.mockReturnValue({
      activeBar: { id: 1, name: 'Wigwam Spirits' },
      isAuthenticated: false,
      scanShelfPhoto: jest.fn(),
      addScannedBottlesToShelf: jest.fn(),
    });

    const { getByText } = render(<ScannerScreen />);
    expect(getByText('AI Shelf Camera')).toBeTruthy();
    expect(getByText(/Sign in under the Account tab/i)).toBeTruthy();
  });

  it('requests permission or lets user pick from library when camera permission is denied', () => {
    const requestPermission = jest.fn();
    mockedUseCameraPermissions.mockReturnValue([{ granted: false }, requestPermission]);
    mockedUseMobileBar.mockReturnValue({
      activeBar: { id: 1, name: 'Wigwam Spirits' },
      isAuthenticated: true,
      scanShelfPhoto: jest.fn(),
      addScannedBottlesToShelf: jest.fn(),
    });

    const { getByText } = render(<ScannerScreen />);
    fireEvent.press(getByText('Grant Camera Permission'));
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(getByText('Pick from Photo Library')).toBeTruthy();
  });

  it('transcodes photo library pick as Compatible JPEG, lets user review/toggle matches, and confirms additions', async () => {
    const scanShelfPhoto = jest.fn().mockResolvedValue({
      matched: [
        { id: 1, name: 'Bourbon Whiskey', alreadyInShelf: true },
        { id: 14, name: 'Green Chartreuse', alreadyInShelf: false },
        { id: 25, name: 'Absinthe Verte', alreadyInShelf: false },
      ],
      unmatched: ['Mystery Bitters'],
    });
    const addScannedBottlesToShelf = jest.fn().mockResolvedValue(undefined);

    mockedUseCameraPermissions.mockReturnValue([{ granted: false }, jest.fn()]);
    mockedUseMobileBar.mockReturnValue({
      activeBar: { id: 2, name: 'Gramercy' },
      isAuthenticated: true,
      scanShelfPhoto,
      addScannedBottlesToShelf,
    });
    mockedLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///compatible.jpg', fileName: 'shelf.jpg', mimeType: 'image/jpeg' }],
    });

    const { getByText, findByText } = render(<ScannerScreen />);
    fireEvent.press(getByText('Pick from Photo Library'));

    await waitFor(() => {
      expect(mockedLaunchLibrary).toHaveBeenCalledWith({
        mediaTypes: ['images'],
        quality: 0.6,
        preferredAssetRepresentationMode: 'compatible',
      });
      expect(scanShelfPhoto).toHaveBeenCalledWith('file:///compatible.jpg', {
        fileName: 'shelf.jpg',
        mimeType: 'image/jpeg',
      });
    });

    expect(await findByText('New Additions (2)')).toBeTruthy();
    expect(getByText('Already on Shelf (1)')).toBeTruthy();
    expect(getByText('Bourbon Whiskey')).toBeTruthy();
    expect(getByText('Unmatched Labels (1)')).toBeTruthy();
    expect(getByText('Mystery Bitters')).toBeTruthy();

    // Toggle off Green Chartreuse -> only 1 selected
    fireEvent.press(getByText('Green Chartreuse'));
    expect(getByText('Confirm & Add 1 Bottle')).toBeTruthy();

    // Clear -> 0 selected, Select All -> 2 selected
    fireEvent.press(getByText('Clear'));
    expect(getByText('Confirm & Add 0 Bottles')).toBeTruthy();

    fireEvent.press(getByText('Select All'));
    fireEvent.press(getByText('Confirm & Add 2 Bottles'));

    await waitFor(() => {
      expect(addScannedBottlesToShelf).toHaveBeenCalledWith([14, 25], []);
    });
  });

  it('lets user select unmatched labels for Create & Add when matched is empty', async () => {
    const scanShelfPhoto = jest.fn().mockResolvedValue({
      matched: [],
      unmatched: ['Forthave Red Aperitivo'],
    });
    const addScannedBottlesToShelf = jest.fn().mockResolvedValue(undefined);

    mockedUseCameraPermissions.mockReturnValue([{ granted: false }, jest.fn()]);
    mockedUseMobileBar.mockReturnValue({
      activeBar: { id: 2, name: 'Gramercy Speak Easy' },
      isAuthenticated: true,
      scanShelfPhoto,
      addScannedBottlesToShelf,
    });
    mockedLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.jpg', fileName: 'photo.jpg', mimeType: 'image/jpeg' }],
    });

    const { getByText, findByText } = render(<ScannerScreen />);
    fireEvent.press(getByText('Pick from Photo Library'));

    expect(await findByText('Unmatched Labels (1)')).toBeTruthy();
    expect(getByText('Confirm & Add 0 Bottles')).toBeTruthy();

    fireEvent.press(getByText('Forthave Red Aperitivo'));
    expect(getByText('Create & Add')).toBeTruthy();
    expect(getByText('Confirm & Add 1 Bottle')).toBeTruthy();

    fireEvent.press(getByText('Confirm & Add 1 Bottle'));
    await waitFor(() => {
      expect(addScannedBottlesToShelf).toHaveBeenCalledWith([], ['Forthave Red Aperitivo']);
    });
  });

  it('shows inline error state and Retry Scan button when shelf analysis fails', async () => {
    const scanShelfPhoto = jest
      .fn()
      .mockRejectedValueOnce(new Error('HTTP 400: API key not valid.'))
      .mockResolvedValueOnce({ matched: [], unmatched: [] });

    mockedUseCameraPermissions.mockReturnValue([{ granted: false }, jest.fn()]);
    mockedUseMobileBar.mockReturnValue({
      activeBar: { id: 2, name: 'Gramercy' },
      isAuthenticated: true,
      scanShelfPhoto,
      addScannedBottlesToShelf: jest.fn(),
    });
    mockedLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.jpg', fileName: 'photo.jpg', mimeType: 'image/jpeg' }],
    });

    const { getByText, findByText } = render(<ScannerScreen />);
    fireEvent.press(getByText('Pick from Photo Library'));

    expect(await findByText('Shelf Scan Failed')).toBeTruthy();
    expect(getByText('HTTP 400: API key not valid.')).toBeTruthy();

    fireEvent.press(getByText('Retry Scan'));
    await waitFor(() => {
      expect(scanShelfPhoto).toHaveBeenCalledTimes(2);
    });
    expect(await findByText(/No catalog bottles matched this photo/i)).toBeTruthy();
  });
});
