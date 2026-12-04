import { Haptics, ImpactStyle } from '@capacitor/haptics';

import { isNative } from './platform';

/** A short tap for drag pick-up and similar. navigator.vibrate does nothing on iOS, so the app uses the native engine. */
export const buzz = () => {
	if (isNative) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
	else navigator.vibrate?.(15);
};
