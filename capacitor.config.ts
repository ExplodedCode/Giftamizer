import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
	appId: 'com.giftamizer.giftamizer',
	appName: 'Giftamizer',
	// vite.config.ts keeps CRA's output path
	webDir: 'build',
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
			updateUrl: `${process.env.REACT_APP_SUPABASE_URL || 'https://api.giftamizer.com'}/functions/v1/app-update`,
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
