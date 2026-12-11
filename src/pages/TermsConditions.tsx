import React from 'react';

import { Link } from 'react-router-dom';

import Copyright from './Copyright';
import { GiftIcon } from '../components/SvgIcons';
import { Button } from '../components/ui/button';
import { externalLinkProps } from '../lib/externalLink';
import { CONTACT_EMAIL } from '../lib/terms';

function TermsConditions() {
	return (
		<div className='min-h-dvh bg-background'>
			<header className='sticky top-0 z-40 border-b border-border bg-background/80 pt-[var(--sat)] pr-[var(--sar)] pl-[var(--sal)] backdrop-blur-sm'>
				<div className='mx-auto flex h-16 max-w-4xl items-center justify-between px-4'>
					<Link to='/' className='flex items-center gap-2'>
						<GiftIcon className='size-7 text-primary' />
						<span className='text-xl font-semibold tracking-tight'>Giftamizer</span>
					</Link>
					<Button variant='ghost' asChild>
						<Link to='/signin'>Sign In</Link>
					</Button>
				</div>
			</header>

			<div className='mx-auto max-w-4xl px-4 pt-8 pb-16 text-sm leading-relaxed [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline [&_li]:my-1 [&_p]:my-3 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6'>
				<h1 className='mb-4 text-2xl font-bold tracking-tight'>Terms &amp; Conditions</h1>
				<p>
					By using the app, these terms will automatically apply to you – you should make sure therefore that you read them carefully before using the app. You’re not allowed
					to copy, or modify the app, any part of the app, or our trademarks in any way. You’re not allowed to attempt to extract the source code of the app, and you also shouldn’t try to
					translate the app into other languages, or make derivative versions. The app itself, and all the trade marks, copyright, database rights and other intellectual property rights
					related to it, still belong to Evan Trowbridge.
				</p>
				<p>
					Evan Trowbridge is committed to ensuring that the app is as useful and efficient as possible. For that reason, we reserve the right to make changes to the app or to charge for its
					services, at any time and for any reason. We will never charge you for the app or its services without making it very clear to you exactly what you’re paying for.
				</p>
				<p>
					The Giftamizer app stores and processes personal data that you have provided to us, in order to provide my Service. It’s your responsibility to keep your device and access to the
					app secure.
				</p>
				<div>
					<p>The app does use third party services that declare their own Terms and Conditions.</p> <p>Link to Terms and Conditions of third party service providers used by the app</p>
					<ul>
						<li>
							<a {...externalLinkProps('https://policies.google.com/terms')}>
								Google
							</a>
						</li>
					</ul>
				</div>
				<p>
					You should be aware that there are certain things that Evan Trowbridge will not take responsibility for. Certain functions of the app will require the app to have an active
					internet connection. The connection can be Wi-Fi, or provided by your mobile network provider, but Evan Trowbridge cannot take responsibility for the app not working at full
					functionality if you don’t have access to Wi-Fi, and you don’t have any of your data allowance left.
				</p>
				<p></p>
				<p>
					If you’re using the app outside of an area with Wi-Fi, you should remember that your terms of the agreement with your mobile network provider will still apply. As a result, you may
					be charged by your mobile provider for the cost of data for the duration of the connection while accessing the app, or other third party charges. In using the app, you’re accepting
					responsibility for any such charges, including roaming data charges if you use the app outside of your home territory (i.e. region or country) without turning off data roaming. If
					you are not the bill payer for the device on which you’re using the app, please be aware that we assume that you have received permission from the bill payer for using the app.
				</p>
				<p>
					Along the same lines, Evan Trowbridge cannot always take responsibility for the way you use the app i.e. You need to make sure that your device stays charged – if it runs out of
					battery and you can’t turn it on to avail the Service, Evan Trowbridge cannot accept responsibility.
				</p>
				<p>
					With respect to Evan Trowbridge’s responsibility for your use of the app, when you’re using the app, it’s important to bear in mind that although we endeavour to ensure that it is
					updated and correct at all times, we do rely on third parties to provide information to us so that we can make it available to you. Evan Trowbridge accepts no liability for any
					loss, direct or indirect, you experience as a result of relying wholly on this functionality of the app.
				</p>
				<p>
					At some point, we may wish to update the app. We may also wish to stop providing the app, and may terminate use of it at any time without giving notice of termination to you.
					Unless we tell you otherwise, upon any termination, (a) the rights and licenses granted to you in these terms will end; (b) you must stop using the app.
				</p>
				<p id='user-content'>
					<strong>User Content &amp; Conduct</strong>
				</p>
				<p>
					Giftamizer lets you share things you create (your name, bio and photo, items, lists and groups) with the people in your groups. You are responsible for what you share.
					There is no tolerance for objectionable or abusive content, or for abusive users. You agree not to post anything that is:
				</p>
				<ul>
					<li>offensive, obscene, sexually explicit or violent;</li>
					<li>harassing, bullying, threatening or hateful toward any person or group;</li>
					<li>spam, a scam, or misleading; or</li>
					<li>illegal, or that infringes someone else’s rights.</li>
				</ul>
				<p>
					Giftamizer filters objectionable language, and you can report any profile, item, list or group, and block any user, from the ⋮ menu next to it. Reported content is hidden
					from you right away, and blocking someone hides their profile, lists, items and activity from you. We review reports within 24 hours. When content breaks these terms we
					remove it, and we remove the user who posted it from Giftamizer.
				</p>
				<p>
					You can also report a concern at any time by contacting us at {CONTACT_EMAIL}.
				</p>
				<p>
					<strong>Changes to This Terms and Conditions</strong>
				</p>
				<p>
					I may update our Terms and Conditions from time to time. Thus, you are advised to review this page periodically for any changes. I will notify you of any changes by posting the new
					Terms and Conditions on this page.
				</p>
				<p>These terms and conditions are effective as of 12/10/2026</p>
				<p>
					<strong>Contact Us</strong>
				</p>
				<p>If you have any questions or suggestions about my Terms and Conditions, do not hesitate to contact me at {CONTACT_EMAIL}.</p>
			</div>

			<div className='border-t border-border'>
				<Copyright />
			</div>
		</div>
	);
}

export default TermsConditions;
