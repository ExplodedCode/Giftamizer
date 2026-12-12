// The small part of demo mode that the rest of the app imports. Everything else in lib/demo is
// loaded with import() only when a demo starts, so people who never try it download none of it.

/** sessionStorage: the id of the demo running in this tab. Closing the tab ends the demo. */
const SESSION_KEY = 'giftamizer.demo';
/** localStorage: a demo the visitor chose to keep, waiting for their new account (see DemoImportGate). */
const PENDING_KEY = 'giftamizer.demo.pending';

export function getDemoSessionId(): string | null {
	try {
		return window.sessionStorage.getItem(SESSION_KEY);
	} catch {
		return null;
	}
}

export function setDemoSessionId(id: string | null) {
	try {
		if (id) window.sessionStorage.setItem(SESSION_KEY, id);
		else window.sessionStorage.removeItem(SESSION_KEY);
	} catch {
		// storage blocked: the demo can't start in this browser
	}
}

/** True while this tab is running the demo. */
export const isDemoMode = () => !!getDemoSessionId();

export function getPendingImportId(): string | null {
	try {
		return window.localStorage.getItem(PENDING_KEY);
	} catch {
		return null;
	}
}

export function setPendingImportId(id: string | null) {
	try {
		if (id) window.localStorage.setItem(PENDING_KEY, id);
		else window.localStorage.removeItem(PENDING_KEY);
		// a new (or no) waiting demo hasn't been claimed by an account yet
		window.localStorage.removeItem(PENDING_USER_KEY);
	} catch {
		// storage blocked: nothing waits for a new account then
	}
}

/** localStorage: the account made on the sign-up form for the waiting demo, the only one it's offered to. */
const PENDING_USER_KEY = 'giftamizer.demo.pending.user';

export function getPendingImportUser(): string | null {
	try {
		return window.localStorage.getItem(PENDING_USER_KEY);
	} catch {
		return null;
	}
}

export function setPendingImportUser(userId: string) {
	try {
		window.localStorage.setItem(PENDING_USER_KEY, userId);
	} catch {
		// storage blocked: DemoImportGate falls back to checking that the account is brand new
	}
}

/** localStorage: this browser has run a demo, so IndexedDB may hold old ones to tidy. */
const USED_KEY = 'giftamizer.demo.used';

export function markDemoUsed() {
	try {
		window.localStorage.setItem(USED_KEY, '1');
	} catch {
		// storage blocked
	}
}

/** True when this browser has run a demo before (so there may be old ones to tidy). */
export function hasDemoHistory() {
	try {
		return window.localStorage.getItem(USED_KEY) === '1';
	} catch {
		return false;
	}
}

//#region Demo client marker

const demoClients = new WeakSet<object>();

export function markDemoClient(client: object) {
	demoClients.add(client);
}

/** True for the in-browser demo client (see lib/demo/client.ts). */
export function isDemoClient(client: unknown): boolean {
	return typeof client === 'object' && client !== null && demoClients.has(client);
}

//#endregion

//#region Demo pictures
// Demo pictures never live on a server, so storageUrls.ts asks the demo for them instead of
// signing a URL. The demo registers the lookup when it starts.

type DemoImageResolver = (bucket: string, path: string) => string | undefined;
let imageResolver: DemoImageResolver | null = null;

export function setDemoImageResolver(resolver: DemoImageResolver) {
	imageResolver = resolver;
}

export function resolveDemoImage(bucket: string, path: string): string | undefined {
	return imageResolver?.(bucket, path);
}

//#endregion

//#region Import offer hold
// While DemoImportGate checks for (or shows) a demo waiting for this new account, the welcome dialog
// waits, so the two never stack. After an import the demo's finished welcome comes over with the
// profile; after "Start fresh" the welcome opens as usual.

let importHold = getPendingImportId() !== null;
const holdListeners = new Set<() => void>();

export const getDemoImportHold = () => importHold;

export function setDemoImportHold(next: boolean) {
	if (importHold === next) return;
	importHold = next;
	holdListeners.forEach((listener) => listener());
}

export function subscribeDemoImportHold(listener: () => void) {
	holdListeners.add(listener);
	return () => {
		holdListeners.delete(listener);
	};
}

//#endregion
