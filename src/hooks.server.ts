import type { Handle } from '@sveltejs/kit';

// Demo authentication: every request is attributed to a fixed demo user.
// In a real app this would verify a session cookie against your auth provider.
// Remote functions read this via getRequestEvent().locals.user (docs/course/08, §8.7).
export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = { id: 'demo-user', name: 'Demo Trader' };
	return resolve(event);
};
