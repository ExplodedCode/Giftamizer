import type { CapacitorConfig } from '@capacitor/cli';

// read .env the way the Vite build does, so the native settings match the bundled server address
// (variables already set in the shell win, as they do for Vite)
try {
	process.loadEnvFile('.env');
} catch {
	// no .env: rely on the shell
}

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL || 'https://api.giftamizer.com';
// a local dev backend over plain HTTP; never true for a release build pointed at api.giftamizer.com
const httpBackend = supabaseUrl.startsWith('http://');

const config: CapacitorConfig = {
	appId: 'com.giftamizer.giftamizer',
	appName: 'Giftamizer',
	// vite.config.ts keeps CRA's output path
	webDir: 'build',
	...(httpBackend && {
		server: {
			// Android: cap sync permits cleartext in network_security_config.xml
			cleartext: true,
			// Android: serve the app from http://localhost instead of https://localhost. From an https page the
			// WebView blocks http:// images even with allowMixedContent, so avoid mixed content altogether.
			// localhost is still a secure context, so PKCE (crypto.subtle) keeps working.
			androidScheme: 'http',
		},
	}),
	ios: {
		// let the web layout handle the notch and home indicator (env(safe-area-inset-*))
		contentInset: 'never',
	},
	experimental: {
		ios: {
			// avoids a Swift Package Manager name clash with the Firebase SDK (capawesome-team/capacitor-firebase#959)
			spm: { packageOptions: { '@capacitor-firebase/messaging': { symlink: true } } },
		},
	},
	plugins: {
		SystemBars: {
			// Android: draw edge to edge and publish the insets as --safe-area-inset-* for index.css
			insetsHandling: 'css',
		},
		CapacitorShareTarget: {
			// iOS: the share extension saves what was shared here (see docs/mobile.md)
			appGroupId: 'group.com.giftamizer.giftamizer',
		},
		CapacitorUpdater: {
			// Over-the-air web updates from our own backend (Giftamizer-Supabase app-update), not Capgo's cloud.
			// Check when the app comes to the foreground, download in the background, apply on the next switch.
			autoUpdate: true,
			updateUrl: `${supabaseUrl}/functions/v1/app-update`,
			// empty = never contact Capgo
			statsUrl: '',
			channelUrl: '',
			// the new build must call notifyAppReady() (NativeBridge) within this time or the app rolls back
			appReadyTimeout: 15000,
		},
		SocialLogin: {
			// only bundle what the app uses
			providers: { google: true, apple: true, facebook: false, twitter: false },
		},
		SplashScreen: {
			launchAutoHide: true,
			backgroundColor: '#059669',
		},
	},
};

export default config;
