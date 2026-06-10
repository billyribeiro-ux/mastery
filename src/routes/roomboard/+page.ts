import type { PageLoad } from './$types';

export const load: PageLoad = () => ({
	seo: {
		title: 'RoomBoard',
		description:
			'Live trading-room dashboard — the remote-functions capstone from the mastery course.'
	}
});
