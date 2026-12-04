import { Capacitor } from '@capacitor/core';

/** True inside the iOS/Android app, false for the website and the installed PWA. */
export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform() as 'ios' | 'android' | 'web';

/** Where the production web app lives. Links shared with other people must use this, never the app's own origin. */
export const APP_ORIGIN = 'https://giftamizer.com';
export const APP_HOST = new URL(APP_ORIGIN).host;

/** Custom-scheme return address for sign-in flows that run in the system browser. Must be in GoTrue's redirect allowlist. */
export const NATIVE_REDIRECT = 'com.giftamizer.giftamizer://auth/callback';

const isProdWeb = !isNative && window.location.host === APP_HOST;

/** Google sign-in only works from the production site and the app (its redirect URI is not registered for dev hosts). */
export const canUseGoogle = isNative || isProdWeb;

/** Localhost, LAN and preview hosts. The app is never a "dev build" even though its host is localhost. */
export const isDevBuild = !isNative && !isProdWeb;

/** Origin to put in links people share: production for the app, the current site otherwise. */
export const shareOrigin = isNative ? APP_ORIGIN : window.location.origin;
