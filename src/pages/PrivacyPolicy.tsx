import React from 'react';

import { Link } from 'react-router-dom';

import Copyright from './Copyright';
import { GiftIcon } from '../components/SvgIcons';
import { Button } from '../components/ui/button';
import { externalLinkProps } from '../lib/externalLink';

function PrivacyPolicy() {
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
				<h1 className='mb-4 text-2xl font-bold tracking-tight'>Privacy Policy</h1>
				<p>Evan Trowbridge built the Giftamizer app as a Free app. This SERVICE is provided by Evan Trowbridge at no cost and is intended for use as is.</p>
				<p>This page is used to inform visitors regarding my policies with the collection, use, and disclosure of Personal Information if anyone decided to use my Service.</p>
				<p>
					If you choose to use my Service, then you agree to the collection and use of information in relation to this policy. The Personal Information that I collect is used for providing
					and improving the Service. I will not use or share your information with anyone except as described in this Privacy Policy.
				</p>
				<p>
					The terms used in this Privacy Policy have the same meanings as in our <Link to={'/terms'}>Terms and Conditions</Link>, which is accessible at Giftamizer unless otherwise defined
					in this Privacy Policy.
				</p>
				<p>
					<strong>Information Collection and Use</strong>
				</p>
				<p>
					For a better experience, while using our Service, I may require you to provide us with certain personally identifiable information, including but not limited to your name, email
					address, images(group and account cards), personal data(gift ideas).
				</p>
				<div>
					<p>The app does use third party services that may collect information used to identify you.</p> <p>Link to privacy policy of third party service providers used by the app</p>
					<ul>
						<li>
							<a {...externalLinkProps('https://www.google.com/policies/privacy/')}>
								Google
							</a>
						</li>
					</ul>
				</div>
				<p>
					<strong>Log Data</strong>
				</p>
				<p>
					I want to inform you that whenever you use my Service, in a case of an error in the app I collect data and information (through third party products) on your device called Log Data.
					This Log Data may include information such as your device Internet Protocol (“IP”) address, device name, operating system version, the configuration of the app when utilizing my
					Service, the time and date of your use of the Service, and other statistics.
				</p>
				<p>
					<strong>Cookies</strong>
				</p>
				<p>
					Cookies are files with a small amount of data that are commonly used as anonymous unique identifiers. These are sent to your browser from the websites that you visit and are stored
					on your device's internal memory.
				</p>
				<p>
					This Service does not use these “cookies” explicitly. However, the app may use third party code and libraries that use “cookies” to collect information and improve their services.
					You have the option to either accept or refuse these cookies and know when a cookie is being sent to your device. If you choose to refuse our cookies, you may not be able to use
					some portions of this Service.
				</p>
				<p>
					<strong>Service Providers</strong>
				</p>
				<p>I may employ third-party companies and individuals due to the following reasons:</p>
				<ul>
					<li>To facilitate our Service;</li> <li>To provide the Service on our behalf;</li> <li>To perform Service-related services; or</li>
					<li>To assist us in analyzing how our Service is used.</li>
				</ul>
				<p>
					I want to inform users of this Service that these third parties have access to your Personal Information. The reason is to perform the tasks assigned to them on our behalf.
					However, they are obligated not to disclose or use the information for any other purpose.
				</p>
				<p>
					<strong>Security</strong>
				</p>
				<p>
					I value your trust in providing us your Personal Information, thus we are striving to use commercially acceptable means of protecting it. But remember that no method of
					transmission over the internet, or method of electronic storage is 100% secure and reliable, and I cannot guarantee its absolute security.
				</p>
				<p>
					<strong>Links to Other Sites</strong>
				</p>
				<p>
					This Service may contain links to other sites. If you click on a third-party link, you will be directed to that site. Note that these external sites are not operated by me.
					Therefore, I strongly advise you to review the Privacy Policy of these websites. I have no control over and assume no responsibility for the content, privacy policies, or practices
					of any third-party sites or services.
				</p>
				<p>
					<strong>Children’s Privacy</strong>
				</p>
				<p>
					These Services do not address anyone under the age of 13. I do not knowingly collect personally identifiable information from children under 13. In the case I discover that a child
					under 13 has provided me with personal information, I immediately delete this from our servers. If you are a parent or guardian and you are aware that your child has provided us
					with personal information, please contact me so that I will be able to do necessary actions.
				</p>
				<p id='delete-account'>
					<strong>Deleting Your Account and Data</strong>
				</p>
				<p>You can delete your Giftamizer account at any time from the app or the website:</p>
				<ul>
					<li>Sign in, open Settings, scroll to the Danger Zone section, and choose Delete My Account.</li>
					<li>If you own a group and nobody else co-owns it, you must add another owner or delete the group before you can delete your account.</li>
				</ul>
				<p>
					Deleting your account permanently removes your profile, lists, items, photos, group memberships, notifications and push notification tokens. Backups are rotated automatically,
					so remaining copies age out of them over time. To request deletion without signing in, contact me at evan@trowbridge.tech from the email address on your account.
				</p>
				<p>
					<strong>Changes to This Privacy Policy</strong>
				</p>
				<p>
					I may update our Privacy Policy from time to time. Thus, you are advised to review this page periodically for any changes. I will notify you of any changes by posting the new
					Privacy Policy on this page.
				</p>
				<p>This policy is effective as of 12/01/2020</p>
				<p>
					<strong>Contact Us</strong>
				</p>
				<p>If you have any questions or suggestions about my Privacy Policy, do not hesitate to contact me at evan@trowbridge.tech.</p>
			</div>

			<div className='border-t border-border'>
				<Copyright />
			</div>
		</div>
	);
}

export default PrivacyPolicy;
