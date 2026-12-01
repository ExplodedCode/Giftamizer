/**
 * Plain-language explanations of the optional features, shared by the welcome
 * dialog and the Settings page so they always describe things the same way.
 */
export const FEATURE_COPY = {
	shareEverything: {
		title: 'Share everything',
		description: 'Every group you join sees all of your gift ideas. Quick and easy, and right for most people.',
	},
	lists: {
		title: 'Separate lists',
		description: 'Keep different lists for different circles, like your family and your friends, and pick which groups see each one. You can also manage lists for kids or pets.',
		settingsHelper: 'Keep different lists for different circles, like your family and your friends, and pick which groups see each one. You can also manage separate lists for kids or pets.',
	},
	archive: {
		title: 'Archive',
		description: 'Got the gift, or saving an idea for next year? Archiving hides an item from your groups without deleting it. Bring it back anytime.',
		settingsHelper: 'Hide items from your groups without deleting them, like gifts you’ve received or ideas for next year. Bring them back anytime.',
	},
	trash: {
		title: 'Trash',
		description: 'Deleted something by mistake? With Trash on, deleted items wait in the Trash until you restore them or empty it.',
		settingsHelper: 'Deleted items wait in the Trash until you restore them or empty it, so an accidental delete is easy to undo.',
	},
} as const;
