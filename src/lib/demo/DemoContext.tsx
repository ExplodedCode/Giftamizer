import * as React from 'react';

export interface DemoControls {
	/** True while the app is running on demo data. */
	isDemo: boolean;
	/** Leaves the demo and throws its data away. */
	exit: () => Promise<void>;
	/** Keeps the demo for a new account and goes to sign-up. */
	convert: () => Promise<void>;
}

const notInDemo = async () => undefined;

const DemoContext = React.createContext<DemoControls>({ isDemo: false, exit: notInDemo, convert: notInDemo });

export const DemoProvider = DemoContext.Provider;

export const useDemo = () => React.useContext(DemoContext);
