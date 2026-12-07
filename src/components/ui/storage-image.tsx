import * as React from 'react';

import { useRefreshingSrc } from '../../lib/useSupabase/hooks/useRefreshingSrc';

/** An <img> for photos from private storage: a signed URL that has expired is swapped for a fresh one instead of showing a broken image. */
function StorageImage({ src, onError, ...props }: React.ImgHTMLAttributes<HTMLImageElement>) {
	const refreshing = useRefreshingSrc(src);

	return (
		<img
			{...props}
			src={refreshing.src}
			onError={(event) => {
				refreshing.onError();
				onError?.(event);
			}}
		/>
	);
}

export { StorageImage };
