import type * as React from 'react';
import { Browser } from '@capacitor/browser';

import { isNative } from './platform';

/**
 * Props for an <a> that leaves Giftamizer (stores, policies). On the web it is a normal
 * new-tab link. In the app it opens the system browser, so people can't end up inside a
 * store's page in the app's own window with no way back.
 */
export const externalLinkProps = (href: string) => ({
	href,
	target: '_blank',
	rel: 'noreferrer',
	onClick: (event: React.MouseEvent) => {
		if (!isNative) return;
		event.preventDefault();
		Browser.open({ url: href });
	},
});
