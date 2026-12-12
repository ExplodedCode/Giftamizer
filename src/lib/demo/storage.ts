// /storage/v1: pictures are kept in the demo record as Blobs (uploads) or URLs (the sample ones).
import { randomId } from '../utils';
import type { DemoDB } from './db';
import type { DemoResponse } from './postgrest';

// One object URL per uploaded Blob. Never revoked: a page may still be showing an older one,
// and a demo only ever holds a handful.
const objectUrls = new WeakMap<Blob, string>();

/** A URL an <img> can show for a demo picture, or undefined when there is none. */
export function demoImageUrl(db: DemoDB, bucket: string, path: string): string | undefined {
	const value = db.record.images[`${bucket}/${path}`];
	if (value === undefined || typeof value === 'string') return value;
	let url = objectUrls.get(value);
	if (!url) {
		url = URL.createObjectURL(value);
		objectUrls.set(value, url);
	}
	return url;
}

async function fileFromBody(body: unknown): Promise<Blob | undefined> {
	if (body instanceof Blob) return body;
	if (body instanceof FormData) {
		for (const [, value] of body.entries()) if (value instanceof Blob) return value;
		return undefined;
	}
	if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return new Blob([body as ArrayBuffer], { type: 'image/jpeg' });
	return undefined;
}

const decode = (path: string) => path.split('/').map(decodeURIComponent).join('/');

export async function handleStorage(db: DemoDB, method: string, route: string, body: unknown): Promise<DemoResponse> {
	const parts = route.split('/'); // object/<bucket>/<path...> | object/sign/<bucket>[/<path...>] | object/list/<bucket>

	if (parts[0] !== 'object') return { status: 404, body: { statusCode: '404', error: 'not_found', message: 'Not available in the demo' } };

	if (parts[1] === 'sign') {
		const bucket = parts[2];
		const sign = (path: string) => (db.record.images[`${bucket}/${path}`] !== undefined ? `/object/sign/${bucket}/${path}?token=demo` : null);
		if (parts.length > 3) {
			const path = decode(parts.slice(3).join('/'));
			const signedURL = sign(path);
			return signedURL ? { status: 200, body: { signedURL } } : { status: 400, body: { statusCode: '404', error: 'not_found', message: 'Object not found' } };
		}
		const paths: string[] = (body as { paths?: string[] })?.paths ?? [];
		return { status: 200, body: paths.map((path) => ({ path, signedURL: sign(path), error: sign(path) ? null : 'Either the object does not exist or you do not have access to it' })) };
	}

	if (parts[1] === 'list') return { status: 200, body: [] };

	const bucket = parts[1];
	if (method === 'DELETE') {
		const prefixes: string[] = (body as { prefixes?: string[] })?.prefixes ?? [];
		const removed = prefixes.filter((path) => db.record.images[`${bucket}/${path}`] !== undefined);
		removed.forEach((path) => delete db.record.images[`${bucket}/${path}`]);
		db.save();
		return { status: 200, body: removed.map((name) => ({ name, bucket_id: bucket })) };
	}

	if (method === 'POST' || method === 'PUT') {
		const path = decode(parts.slice(2).join('/'));
		const file = await fileFromBody(body);
		if (!file) return { status: 400, body: { statusCode: '400', error: 'invalid_file', message: 'No file in the upload' } };
		db.record.images[`${bucket}/${path}`] = file;
		db.save();
		return { status: 200, body: { Key: `${bucket}/${path}`, Id: randomId() } };
	}

	return { status: 404, body: { statusCode: '404', error: 'not_found', message: 'Not available in the demo' } };
}
