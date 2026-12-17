import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.quozira.workspace',
  appName: 'Quozira Workspace',
  webDir: 'public',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'http',
    // For development: load from local Next.js dev server
    // Android devices need the network IP, not localhost
    // For production: set CAPACITOR_SERVER_URL to your deployed URL (e.g., https://your-app.vercel.app)
    url: process.env.CAPACITOR_SERVER_URL || 'http://192.168.1.52:3000',
    cleartext: true,
    // Allow navigation to any subpath within the app
    allowNavigation: ['*']
  },
  // iOS configuration
  ios: {
    // Configure iOS WebView settings if needed
    contentInset: 'automatic'
  },
  // Android configuration
  android: {
    // Configure Android WebView settings if needed
    webContentsDebuggingEnabled: true // Set to false for production
  }
};

export default config;
