import { NavigateFunction, useNavigate, useParams } from 'react-router-dom';
import { Mail, UserPlus, Users } from 'lucide-react';

import { useGetGroups } from '../lib/useSupabase';
import { GroupType } from '../lib/useSupabase/types';

import GroupCreate from '../components/GroupCreate';

import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { PageHeader } from '../components/ui/page-header';
import { Spinner } from '../components/ui/spinner';

interface RenderGroupProps {
	index: number;
	group: GroupType;
	navigate: NavigateFunction;
}
function RenderGroup({ index, group, navigate }: RenderGroupProps) {
	return (
		<div className='w-full sm:w-[250px]'>
			<button
				type='button'
				onClick={() => navigate(`/groups/${group.id}`)}
				className='group block w-full animate-in cursor-pointer overflow-hidden rounded-xl border border-border bg-card text-left shadow-xs backdrop-blur-none transition-all outline-none fade-in zoom-in-95 fill-mode-backwards hover:shadow-md hover:ring-2 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-ring'
				style={{ animationDelay: `${index * 25}ms` }}
			>
				<div className='flex h-[250px] w-full items-center justify-center overflow-hidden bg-primary'>
					{group.image ? (
						<img src={group.image} alt={group.name} className='size-full object-cover transition-transform duration-300 group-hover:scale-105' />
					) : (
						<span className='text-[150px] leading-none font-medium text-primary-foreground'>{Array.from(String(group.name).toUpperCase())[0]}</span>
					)}
				</div>

				<div className='p-4'>
					<p className='truncate text-lg font-semibold'>{group.name}</p>
				</div>
			</button>
		</div>
	);
}

export default function Groups() {
	const navigate = useNavigate();
	const { group: groupID, user: userID } = useParams();

	const { data: groups, isLoading } = useGetGroups();
	const inviteCount = groups?.filter((g) => g.my_membership[0].invite).length ?? 0;

	return (
		<>
			<PageHeader crumbs={!userID && groupID ? [{ label: 'Groups', to: '/groups' }, { label: groups?.find((g) => g.id === groupID)?.name }] : [{ label: 'Groups' }]} />

			<div className='mx-auto max-w-6xl px-4 pt-4 pb-12'>
				<div className='flex flex-wrap justify-center gap-4'>
					{groups
						?.filter((g) => !g.my_membership[0].invite)
						.map((group, index) => (
							<RenderGroup key={group.id} index={index} group={group} navigate={navigate} />
						))}
				</div>

				{groups?.filter((g) => !g.my_membership[0].invite)?.length === 0 && (
					<EmptyState
						icon={<Users />}
						title='No groups yet'
						description='A group is a circle of people, like your family or friends, who share wish lists and quietly coordinate gifts. Create one and invite people, or ask someone to send you an invite link.'
						actions={
							<>
								<Button onClick={() => navigate('#new-group')}>
									<UserPlus />
									Create a group
								</Button>
								{inviteCount > 0 && (
									<Button variant='outline' onClick={() => navigate('#group-invitations')}>
										<Mail />
										{inviteCount === 1 ? 'View your invite' : `View ${inviteCount} invites`}
									</Button>
								)}
							</>
						}
					/>
				)}

				{isLoading && (
					<div className='mt-32 flex justify-center'>
						<Spinner size={32} />
					</div>
				)}
			</div>

			<GroupCreate />
		</>
	);
}
