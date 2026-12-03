import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Matches the existing VOLT OUTPOST app in App Store Connect (team 79978S7426).
  appId: 'com.interest.voltoutpost',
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
