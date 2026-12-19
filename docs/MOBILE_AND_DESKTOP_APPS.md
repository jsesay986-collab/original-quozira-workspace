# Mobile App Setup (Capacitor)

This document explains how to build the Quozira Workspace as a mobile application for Android and iOS using Capacitor.

## Architecture Overview

Quozira Workspace is packaged with Capacitor as an installable Android app. Its screens are rendered in an Android WebView connected to the Next.js server because the workspace uses Server-Side Rendering (SSR), server actions, and API routes. It is a native app container with mobile-specific navigation and layouts, but it is not an offline or fully native-rendered client:

- The APK does not contain a static build of the Next.js application
- The app loads the deployed workspace and requires an internet connection
- **Development**: Loads from `http://localhost:3000` (your local dev server)
- **Production**: Loads from your deployed URL (e.g., Vercel, self-hosted)

This approach preserves all server-side features:
- ✅ Server components and server actions
- ✅ Cookie-based authentication with Supabase
- ✅ API routes in `src/app/api/`
- ✅ Row Level Security (RLS)
- ✅ All existing functionality

## Prerequisites

### For Android

1. **Android Studio** - Download from [developer.android.com](https://developer.android.com/studio)
2. **Java JDK 17 or higher** - Required for Android builds
3. **Android SDK** - Installed via Android Studio

### For iOS (Mac only)

iOS development requires a Mac with:
1. **Xcode** - Download from Mac App Store
2. **CocoaPods** - `sudo gem install cocoapods`

## Development

### Android Development

1. Start the Next.js development server:
   ```bash
   npm run dev
   ```

2. In a separate terminal, sync Capacitor (if needed):
   ```bash
   npm run cap:sync
   ```

3. Open the project in Android Studio:
   ```bash
   npm run cap:open:android
   ```

4. In Android Studio, run the app on an emulator or connected device.

The app will load from `http://localhost:3000` - make sure your dev server is running.

### iOS Development (Mac only)

1. On a Mac, add the iOS platform:
   ```bash
   npx cap add ios
   ```

2. Sync Capacitor:
   ```bash
   npm run cap:sync
   ```

3. Open in Xcode:
   ```bash
   npm run cap:open:ios
   ```

4. Build and run from Xcode on a simulator or connected device.

## Building for Production

### Android

1. Deploy your Next.js app to production (e.g., Vercel, self-hosted)
2. Build an installable APK configured to open the deployed workspace:
   ```bash
   npm run android:download
   ```
   This syncs the production URL (default:
   `https://original-quozira-workspace.vercel.app`), builds a debug-signed APK,
   replaces the default Capacitor launcher and splash graphics with Quozira
   branding, and places the APK at `public/downloads/quozira-workspace.apk`.
   Set `CAPACITOR_SERVER_URL` to override the website URL. Include the generated
   APK in the website deployment for `/downloads/quozira-workspace.apk` to be
   available. Bump `versionCode` and `versionName` in
   `android/app/build.gradle` for each published app update.
3. On an Android phone, open the website, tap **Download the Android app (APK)**
   on the sign-in page, then open the downloaded file to install it. Android may
   ask you to allow installs from the browser.

The installed Android app uses a compact phone login, app-specific header,
safe-area spacing, bottom navigation, and Android Back handling. Back returns
through in-app history, closes the navigation drawer first, and requires a
second press at the root before exiting. Forms resize with the Android keyboard.
The app retains the Android status bar and loads the live workspace for
authenticated features. Pinch zoom remains available for accessibility.

After signing in on a device without a saved app PIN, the app offers PIN
creation and confirmation before opening the workspace. The PIN is stored
securely on that device and scoped to the signed-in profile. Users can continue
without setting one. On a device with a saved PIN, the app locks when it goes
into the background and can be reopened with that PIN. Mobile app sessions
have no app-enforced 14-day sign-in timeout; web sessions are unchanged. A new
device requires full sign-in and its own PIN setup. A full sign-in on an
existing device opens the app without an immediate extra PIN prompt. Full
sign-in is required again after an explicit sign-out, session revocation, or
when Supabase can no longer refresh that session.

The mobile auth-session registry depends on the
`20261222000000_mobile_auth_sessions.sql` migration and the native
`QuoziraMobileApp` user-agent marker. Apply the migration before deploying the
web app, then build and install a new APK so the marker is included. Browser
and installed web-app sessions do not use the mobile PIN gate.

Build and install the new APK after a native plugin or Android configuration
change. Web-only layout changes are served by the deployed workspace.

This download is a debug-signed APK intended for direct installation/testing,
not Google Play distribution. Keep using the same signing key for app updates;
installing an APK signed with a different key over an existing app will fail.

### iOS (Mac only)

1. Deploy your Next.js app to production
2. Set the production URL and sync:
   ```bash
   export CAPACITOR_SERVER_URL=https://your-app.vercel.app
   npm run cap:sync
   ```

3. Open in Xcode and follow the standard iOS build and distribution process.

## Configuration

### Capacitor Configuration

Configuration is in `capacitor.config.ts`:

- `appId`: Unique identifier (`com.quozira.workspace`)
- `appName`: Display name (`Quozira Workspace`)
- `webDir`: Directory for web assets (`public`)
- `server.url`: URL to load (controlled by `CAPACITOR_SERVER_URL` environment variable)
- `server.errorPath`: Local recovery screen when the WebView cannot load the workspace
- External links open in the device browser instead of navigating inside the app

### Environment Variables

- `CAPACITOR_SERVER_URL`: Optional. Development uses the configured local server;
  `npm run android:download` defaults to the production workspace URL.

For production, set this to your deployed URL before syncing Capacitor.

## Mobile-Specific Features Added

### Viewport Configuration

The app now includes:
- Proper viewport meta tag for mobile devices
- `viewport-fit: cover` for safe area support
- Theme color matching brand colors
- PWA manifest for better mobile experience

### Safe Area Support

CSS added to handle device notches and home indicators:
- `env(safe-area-inset-top)`
- `env(safe-area-inset-bottom)`
- `env(safe-area-inset-left)`
- `env(safe-area-inset-right)`

### Touch Optimization

- Disabled tap highlight color on mobile for app-like feel
- Reduced motion support for accessibility

### Install from the Workspace

When the workspace is deployed over HTTPS, staff and client users can select
**Install app** in the workspace header. Supported browsers show their native
installation prompt. If no prompt is available, use the browser menu and choose
**Install app** or **Add to Home Screen**. On iPhone or iPad, use **Share** →
**Add to Home Screen**.

This installs the web app, which opens the deployed workspace and requires an
internet connection. It is separate from the Android APK build.

## Important Notes

### Network Requirement

The mobile app requires an internet connection because it loads your Next.js app from a server. It is not a truly offline-capable app.

### Authentication

Authentication works exactly the same as the web version:
- Cookie-based sessions are preserved
- Supabase auth flow unchanged
- All security features maintained

### Environment Variables

All environment variables (Supabase URLs, keys, feature flags) must be configured in your production deployment. The mobile app inherits these from the loaded web application.

## Troubleshooting

### "App not loading"

- Ensure your Next.js dev server is running (development)
- Ensure `CAPACITOR_SERVER_URL` is set correctly (production)
- Check that the URL is accessible from the device/emulator

### "White screen"

- Check Android Studio / Xcode logs for errors
- Verify the server URL is correct
- Check that your deployed app is working in a browser

### "Sync issues"

- Run `npm run cap:sync` after making changes
- Delete and re-add the platform if persistent issues:
  ```bash
  rm -rf android
  npx cap add android
  ```

### "Android build fails"

- Check Android SDK installation
- Verify Java version (JDK 17+)
- Check Android Studio logs for specific errors

## Next Steps

1. Install Android Studio for Android development
2. Test the development build with `npm run cap:open:android`
3. Deploy your Next.js app to production
4. Test with production URL
5. Generate signed release APK
6. Submit to Google Play Store (for Android)
7. For iOS: repeat on a Mac with Xcode
8. Submit to Apple App Store (for iOS)

## Limitations

- Requires internet connection (not offline-capable)
- App size is small (just the webview wrapper)
- Updates to the web app are immediately reflected in the mobile app
- No native push notifications (unless added via Capacitor plugins)
- No background processing (runs only when app is open)
