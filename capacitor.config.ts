import type { CapacitorConfig } from '@capacitor/cli';
import { MOBILE_APP_USER_AGENT_MARKER } from './src/lib/mobile/constants';

const config: CapacitorConfig = {
  appId: 'com.quozira.workspace',
  appName: 'Quozira Workspace',
  webDir: 'public',
  server: {
    androidScheme: 'http',
    // For development: load from local Next.js dev server
    // Android devices need the network IP, not localhost
    // For production: set CAPACITOR_SERVER_URL to your deployed URL (e.g., https://your-app.vercel.app)
    url: process.env.CAPACITOR_SERVER_URL || 'http://192.168.1.52:3000',
    cleartext: true,
    errorPath: 'offline.html',
  },
  // iOS configuration
  ios: {
    // Configure iOS WebView settings if needed
    contentInset: 'automatic',
    appendUserAgent: MOBILE_APP_USER_AGENT_MARKER
  },
  // Android configuration
  android: {
    // Configure Android WebView settings if needed
    appendUserAgent: MOBILE_APP_USER_AGENT_MARKER,
    webContentsDebuggingEnabled: process.env.CAPACITOR_DEBUG !== 'false'
  }
};

export default config;
