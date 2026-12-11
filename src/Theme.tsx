import * as React from 'react';
import { BrowserRouter as Router } from 'react-router-dom';

import Routes from './Routes';
import DevAccountSwitcher from './components/DevAccountSwitcher';
import NativeBridge from './components/NativeBridge';
import AndroidAppPrompt from './components/AndroidAppPrompt';

export default function App() {
	// Bumped by NativeBridge after a long time in the background; remounting re-subscribes realtime.
	const [resumeKey, setResumeKey] = React.useState(0);

	return (
		<Router>
			<NativeBridge onLongResume={() => setResumeKey((k) => k + 1)} />
			<DevAccountSwitcher />
			<Routes key={resumeKey} />
			<AndroidAppPrompt />
		</Router>
	);
}
