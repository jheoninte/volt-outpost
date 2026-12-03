import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Reserve this identifier in the Apple Developer account before first submission.
  appId: 'com.jheoninte.voltoutpost',
  appName: 'VOLT OUTPOST',
  webDir: 'dist-ios',
  backgroundColor: '#111d24',
  ios: {
    contentInset: 'never',
    preferredContentMode: 'mobile',
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
};

export default config;
