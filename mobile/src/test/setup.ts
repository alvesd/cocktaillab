export const mockSecureStoreMap = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) =>
    mockSecureStoreMap.has(key) ? mockSecureStoreMap.get(key)! : null
  ),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMap.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMap.delete(key);
  }),
}));

jest.mock('lucide-react-native', () => {
  const React = require('react');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return function MockLucideIcon() {
          return React.createElement('View', { testID: `icon-${String(prop)}` });
        };
      },
    }
  );
});

jest.mock('expo-camera', () => {
  const React = require('react');
  const CameraView = React.forwardRef(
    (
      { children }: { children?: React.ReactNode },
      _ref: React.ForwardedRef<unknown>
    ) => React.createElement('View', { testID: 'mock-camera-view' }, children)
  );
  return {
    CameraView,
    useCameraPermissions: jest.fn(() => [{ granted: true }, jest.fn()]),
  };
});

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: {
    Compatible: 'compatible',
    Automatic: 'automatic',
    Current: 'current',
  },
}));

beforeEach(() => {
  mockSecureStoreMap.clear();
  jest.clearAllMocks();
});
