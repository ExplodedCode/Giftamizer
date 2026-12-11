import React from 'react';

import { useParams, useNavigate, NavigateFunction, Link } from 'react-router-dom';
import { useBlockedUserIds, useGetGroupMembers, useGetGroups, useGetLists, useGetProfile, useSetGroupPin, useSupabase } from '../lib/useSupabase';
import { Member, ProfileType } from '../lib/useSupabase/types';

import { Baby, Eye, Pin, UserPlus } from 'lucide-react';

import GroupSettingsDialog from '../components/GroupSettingsDialog';
import NotFound from '../components/NotFound';
import SafetyMenu from '../components/SafetyMenu';
import SecretSanta from '../components/SecretSanta';

import { cn } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Collapse } from '../components/ui/collapse';
import { PageHeader } from '../components/ui/page-header';
import { Spinner } from '../components/ui/spinner';
import { SimpleTooltip } from '../components/ui/tooltip';
import { StorageImage } from '../components/ui/storage-image';

const memberCardClassName =
	'group block w-full animate-in cursor-pointer overflow-hidden rounded-xl border border-border bg-card text-left shadow-xs transition-all outline-none fade-in zoom-in-95 fill-mode-backwards hover:shadow-md hover:ring-2 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-ring';

/** Marks a card that opens an editable preview of your own items, as this group sees them. */
function PreviewBadge({ label }: { label: string }) {
	return (
		<span className='absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white'>
			<Eye className='size-3.5' />
			{label}
		</span>
	);
}

interface RenderSelfCardProps {
	profile: ProfileType | undefined;
	userId: string;
	navigate: NavigateFunction;
}
/** You aren't one of the group's members (useGetGroupMembers leaves you out); this card previews what they see of you. */
function RenderSelfCard({ profile, userId, navigate }: RenderSelfCardProps) {
	const { group: groupID } = useParams();
	const name = profile ? `${profile.first_name} ${profile.last_name}` : 'You';

	return (
		<div className='w-full sm:w-[250px]'>
			<button type='button' aria-label='Preview what this group sees of your items' onClick={() => navigate(`/groups/${groupID}/${userId}`)} className={memberCardClassName}>
				<div className='relative flex h-[250px] w-full items-center justify-center overflow-hidden bg-primary'>
					{profile?.image ? (
						<StorageImage src={profile.image} alt={name} className='size-full object-cover transition-transform duration-300 group-hover:scale-105' />
					) : (
						<span className='text-[150px] leading-none font-medium text-primary-foreground'>{Array.from(String((profile?.first_name ?? '') + (profile?.last_name ?? '')).toUpperCase())[0] ?? '?'}</span>
					)}
					<PreviewBadge label='Preview' />
				</div>

				<div className='flex items-center justify-between gap-2 p-4'>
					<p className='truncate text-lg font-semibold'>You</p>
					<Eye className='size-5 shrink-0 text-muted-foreground' />
				</div>
			</button>
		</div>
	);
}

interface RenderMemberProps {
	index: number;
	member: Member;
	/** One of your own child lists: opens an editable preview instead of a member's items. */
	mine?: boolean;
	navigate: NavigateFunction;
}
function RenderMember({ index, member, mine, navigate }: RenderMemberProps) {
	const { group: groupID } = useParams();

	return (
		<div className='w-full sm:w-[250px]'>
			<button
				type='button'
				onClick={() => navigate(`/groups/${groupID}/${member.user_id}`)}
				className={memberCardClassName}
				style={{ animationDelay: `${index * 25}ms` }}
			>
				<div className='relative flex h-[250px] w-full items-center justify-center overflow-hidden bg-primary'>
					{member.profile.image ? (
						<StorageImage src={member.profile.image} alt={`${member.profile.first_name} ${member.profile.last_name}`} className='size-full object-cover transition-transform duration-300 group-hover:scale-105' />
					) : (
						<span className='text-[150px] leading-none font-medium text-primary-foreground'>{Array.from(String(member.profile.first_name + member.profile.last_name).toUpperCase())[0]}</span>
					)}
					{mine && <PreviewBadge label='Your list' />}
				</div>

				<div className='flex items-center justify-between gap-2 p-4'>
					<p className='truncate text-lg font-semibold'>
						{member.profile.first_name} {member.profile.last_name}
					</p>

					{member.child_list && <Baby className='size-5 shrink-0 text-muted-foreground' />}
				</div>
			</button>
		</div>
	);
}

export default function Group() {
	const navigate = useNavigate();
	const { group: groupID, user: userID } = useParams();

	const { user } = useSupabase();
	const { data: profile } = useGetProfile();
	const { data: lists } = useGetLists();
	const { data: groups, isLoading: groupsLoading } = useGetGroups();
	const { data: members, isLoading: membersLoading } = useGetGroupMembers(groupID!);
	const setGroupPin = useSetGroupPin();

	const group = groups?.find((g) => g.id === groupID);
	const pinned = group?.my_membership[0].pinned;
	const owner = !!group?.my_membership[0].owner;

	// Memoized so children (Secret Santa) get a stable array reference.
	const visibleMembers = React.useMemo(() => members?.filter((m) => !m.invite) ?? [], [members]);

	// People you've blocked (and their separate lists) get no card. They're still members, so Secret Santa keeps them.
	const blockedIds = useBlockedUserIds();
	const memberCards = visibleMembers.filter((m) => !blockedIds.has(m.user_id.split('_')[0]));

	return (
		<>
			{groupsLoading || membersLoading ? (
				<div className='mt-32 flex justify-center'>
					<Spinner size={32} />
				</div>
			) : (
				<>
					{!userID && groups?.find((g) => g.id === groupID && !g.my_membership[0].invite) ? (
						<>
							<PageHeader
								crumbs={[{ label: 'Groups', to: '/groups' }, { label: groups?.find((g) => g.id === groupID)?.name }]}
								actions={
									<>
										<SimpleTooltip title={pinned ? 'Unpin' : 'Pin'}>
											<button
												type='button'
												onClick={() => {
													setGroupPin.mutateAsync({ id: groupID!, pinned: !pinned });
												}}
												disabled={setGroupPin.isLoading}
												className={cn(
													'hidden size-9 cursor-pointer items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 md:flex',
													pinned ? 'text-festive hover:bg-festive/10' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
													setGroupPin.isLoading && 'pointer-events-none opacity-50'
												)}
											>
												{setGroupPin.isLoading ? <Spinner size={18} /> : <Pin className={cn('size-5', pinned && 'fill-current')} />}
											</button>
										</SimpleTooltip>

										<GroupSettingsDialog group={groups?.find((g) => g.id === groupID)!} owner={groups?.find((g) => g.id === groupID)?.my_membership[0].owner!} />

										{!owner && group && <SafetyMenu reports={[{ type: 'group', id: group.id, groupId: group.id, name: group.name, label: 'Report group' }]} />}
									</>
								}
							/>

							<ListUnassignedAlert open={profile?.enable_lists && lists?.filter((l) => !l.child_list && l.groups.find((g) => g.id === groupID)).length === 0} />

							<div className='mx-auto max-w-6xl px-4 pt-4 pb-12'>
								{visibleMembers.length > 1 && <SecretSanta group={groups?.find((g) => g.id === groupID)!} members={visibleMembers} />}

								<div className='flex flex-wrap justify-center gap-4'>
									<RenderSelfCard profile={profile} userId={user.id} navigate={navigate} />

									{memberCards.map((member, index) => (
										<RenderMember
											key={member.user_id}
											index={index}
											member={member}
											mine={!!member.child_list && member.user_id.startsWith(`${user.id}_`)}
											navigate={navigate}
										/>
									))}
								</div>

								{visibleMembers.length === 0 && (!groupsLoading || !membersLoading) && (
									<div className='mx-auto mt-10 flex max-w-md flex-col items-center gap-3 text-center'>
										<p className='text-xl font-semibold'>It’s just you so far</p>
										<p className='text-sm text-muted-foreground'>
											{owner
												? 'Invite family and friends by email, or share an invite link. Once they join, you’ll see their wish lists here.'
												: 'Once the group’s owner invites people, you’ll see their wish lists here.'}
										</p>
										{owner && (
											<Button className='mt-1' onClick={() => navigate('#group-settings')}>
												<UserPlus />
												Invite people
											</Button>
										)}
									</div>
								)}
							</div>
						</>
					) : (
						<NotFound />
					)}
				</>
			)}
		</>
	);
}

interface ListUnassignedAlertProps {
	open?: boolean;
}
function ListUnassignedAlert({ open }: ListUnassignedAlertProps) {
	return (
		<Collapse in={!!open}>
			<div className='bg-status-planned/10 px-4 py-2.5 text-sm text-status-planned'>
				You aren’t sharing any lists with this group, so its members can’t see your items.{' '}
				<Link to='/lists' className='font-medium underline underline-offset-4'>
					Share a list
				</Link>
			</div>
		</Collapse>
	);
}
