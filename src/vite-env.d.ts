/// <reference types="vite/client" />

declare module '*.css';

interface ImportMetaEnv {
	readonly REACT_APP_SUPABASE_URL?: string;
	readonly REACT_APP_SUPABASE_ANON_KEY?: string;
	readonly REACT_APP_SUPABASE_SERVICE_ROLE_KEY?: string;
	readonly REACT_APP_IMGBB_KEY?: string;
	/** Google OAuth client IDs for the native sign-in dialogs (see socialSignins.tsx). */
	readonly REACT_APP_GOOGLE_WEB_CLIENT_ID?: string;
	readonly REACT_APP_GOOGLE_IOS_CLIENT_ID?: string;
	/** 'true' once the Android and iOS OAuth clients exist in Google Cloud. */
	readonly REACT_APP_GOOGLE_NATIVE?: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
