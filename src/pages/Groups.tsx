import React from 'react';
import { NavigateFunction, useNavigate, useParams } from 'react-router-dom';
import { Mail, UserPlus, Users } from 'lucide-react';

import { useGetGroups, useSaveGroupOrder } from '../lib/useSupabase';
import { GroupType } from '../lib/useSupabase/types';
import { useSnackbar } from '../lib/snackbar';
import { cn } from '../lib/utils';

import GroupCreate from '../components/GroupCreate';
import SortableList, { DRAG_OVERLAY_CLASS, moveInOrder } from '../components/SortableList';

import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { PageHeader } from '../components/ui/page-header';
import { Spinner } from '../components/ui/spinner';
import { StorageImage } from '../components/ui/storage-image';

interface RenderGroupProps {
	index: number;
	group: GroupType;
	navigate: NavigateFunction;
	/** The inert copy that follows the pointer while dragging. */
	overlay?: boolean;
}
function RenderGroup({ index, group, navigate, overlay }: RenderGroupProps) {
	return (
		<div className='w-full sm:w-[250px]' {...(overlay ? { inert: true } : {})}>
			<button
				type='button'
				onClick={() => navigate(`/groups/${group.id}`)}
				className={cn(
					'group block w-full cursor-pointer overflow-hidden rounded-xl border border-border bg-card text-left shadow-xs backdrop-blur-none transition-all outline-none hover:shadow-md hover:ring-2 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-ring',
					overlay ? DRAG_OVERLAY_CLASS : 'animate-in fade-in zoom-in-95 fill-mode-backwards'
				)}
				style={overlay ? undefined : { animationDelay: `${index * 25}ms` }}
			>
				<div className='flex h-[250px] w-full items-center justify-center overflow-hidden bg-primary'>
					{group.image ? (
						<StorageImage src={group.image} alt={group.name} draggable={false} className='size-full object-cover transition-transform duration-300 group-hover:scale-105' />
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

const getGroupId = (group: GroupType) => group.id;
const getGroupName = (group: GroupType) => group.name;

export default function Groups() {
	const navigate = useNavigate();
	const { group: groupID, user: userID } = useParams();

	const { enqueueSnackbar } = useSnackbar();

	const { data: groups, isLoading } = useGetGroups();
	const inviteCount = groups?.filter((g) => g.my_membership[0].invite).length ?? 0;
	const joinedGroups = React.useMemo(() => groups?.filter((g) => !g.my_membership[0].invite) ?? [], [groups]);

	const saveGroupOrder = useSaveGroupOrder();
	const handleMove = (activeId: string, overId: string) => {
		// Pending invites aren't shown but keep their place in the saved order.
		const order = moveInOrder(
			groups?.map((g) => g.id) ?? [],
			joinedGroups.map((g) => g.id),
			activeId,
			overId
		);
		if (!order) return;
		saveGroupOrder.mutateAsync(order).catch((err) => {
			enqueueSnackbar(`Unable to save the new order! ${err.message}`, { variant: 'error' });
		});
	};

	return (
		<>
			<PageHeader crumbs={!userID && groupID ? [{ label: 'Groups', to: '/groups' }, { label: groups?.find((g) => g.id === groupID)?.name }] : [{ label: 'Groups' }]} />

			<div className='mx-auto max-w-6xl px-4 pt-4 pb-12'>
				<SortableList
					items={joinedGroups}
					getId={getGroupId}
					getLabel={getGroupName}
					onMove={handleMove}
					layout='grid'
					className='flex flex-wrap justify-center gap-4'
					itemClassName='w-full sm:w-[250px]'
					renderItem={(group, index) => <RenderGroup index={index} group={group} navigate={navigate} />}
					renderOverlay={(group) => <RenderGroup index={-1} group={group} navigate={navigate} overlay />}
				/>

				{joinedGroups.length > 1 && <p className='mt-4 text-center text-xs text-muted-foreground'>Press and hold a group to move it.</p>}

				{groups && joinedGroups.length === 0 && (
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
