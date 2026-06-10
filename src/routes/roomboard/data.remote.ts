// RoomBoard remote functions — the capstone data layer (docs/course/08–11).
// Every export here becomes a public endpoint: arguments are schema-validated,
// auth is read from the request event, and mutations refresh queries single-flight.
import * as v from 'valibot';
import { error, invalid, redirect } from '@sveltejs/kit';
import { command, form, getRequestEvent, query } from '$app/server';
import * as db from '$lib/server/roomboard/db';

function requireUser() {
	const { locals } = getRequestEvent();
	if (!locals.user) error(401, 'Sign in required');
	return locals.user;
}

/** query — dynamic read, co-located with whatever component needs it (course §9.2). */
export const getRooms = query(async () => {
	requireUser();
	return db.listRooms();
});

/** query with a validated argument — the argument firewall (course §8.5). */
export const getRoomDetail = query(v.string(), async (id) => {
	requireUser();
	const room = db.getRoom(id);
	if (!room) error(404, 'No such room');
	return room;
});

/** query.batch — N per-row stat lookups coalesce into one request (course §9.3). */
export const getRoomStats = query.batch(v.string(), async (roomIds) => {
	requireUser();
	const lookup = db.statsFor(roomIds);
	return (roomId) => {
		const stats = lookup.get(roomId);
		if (!stats) error(404, `No stats for ${roomId}`);
		return stats;
	};
});

/** query.live — server-pushed heartbeat via an async generator (course §9.4). */
export const getTicker = query.live(async function* () {
	while (true) {
		yield db.tickerSample();
		await new Promise((resolve) => setTimeout(resolve, 1000));
	}
});

/**
 * form — schema-validated, progressively-enhanced creation (course §10.1).
 * Business failures surface as field issues via invalid() (course §10.5);
 * success refreshes getRooms single-flight and redirects (course §10.4).
 */
export const createRoom = form(
	v.object({
		name: v.pipe(v.string(), v.trim(), v.minLength(3, 'Name must be at least 3 characters')),
		focus: v.pipe(v.string(), v.trim(), v.minLength(3, 'Focus must be at least 3 characters'))
	}),
	async ({ name, focus }, issue) => {
		const user = requireUser();

		if (db.roomNameExists(name)) {
			invalid(issue.name(`A room called “${name}” already exists`));
		}

		db.createRoom({ name, focus, createdBy: user.id });
		void getRooms().refresh();
		redirect(303, '/roomboard');
	}
);

/** command — a non-form mutation (join/leave toggle) with single-flight refresh (course §10.6). */
export const toggleJoin = command(v.string(), async (roomId) => {
	const user = requireUser();
	if (!db.getRoom(roomId)) error(404, 'No such room');

	const joined = db.toggleMembership(roomId, user.id);
	void getRooms().refresh();
	return { joined };
});
