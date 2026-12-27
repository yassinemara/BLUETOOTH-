import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.yassinwael.bluetooth',
  appName: 'Bluetooth',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    hostname: 'localhost',
    cleartext: false,
    allowNavigation: [
      '*.googleapis.com',
      '*.firebaseio.com',
      '*.firebaseapp.com',
      '*.googleusercontent.com',
      '*.gstatic.com',
      'images.unsplash.com',
      '*.giphy.com',
    ],
  },
  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#075e54',
    loggingBehavior: 'production',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
    },
  },
};

export default config;
