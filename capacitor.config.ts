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
	plugins: {
		SplashScreen: {
			launchAutoHide: true,
			backgroundColor: '#059669',
		},
	},
};

export default config;
