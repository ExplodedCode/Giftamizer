import * as React from 'react';

import { App } from '@capacitor/app';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

import { isNative, platform } from '../lib/platform';

/**
 * Which build the phone is running: the store version, and the web build inside it. "built-in" is the
 * web app that shipped with the store build; anything else was installed over the air (see docs/mobile.md).
 * Nothing on the website, where there is no store build to tell apart.
 */
function AppVersion() {
	const [text, setText] = React.useState<string>();

	React.useEffect(() => {
		if (!isNative) return;

		Promise.all([App.getInfo(), CapacitorUpdater.current()])
			.then(([info, { bundle }]) => {
				const web = bundle.version === 'builtin' ? 'built-in' : bundle.version;
				setText(`Giftamizer ${info.version} (${info.build}) on ${platform === 'ios' ? 'iOS' : 'Android'} · web build ${web}`);
			})
			.catch((error) => console.error('AppVersion', error));
	}, []);

	if (!text) return null;
	return <p className='text-center text-xs break-all text-muted-foreground'>{text}</p>;
}

export default AppVersion;
