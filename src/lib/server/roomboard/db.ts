// In-memory data layer for the RoomBoard capstone (docs/course/12, §12.6).
// Stands in for a real database so the remote functions have something to talk to.
// Module scope is fine here because this is shared app data (like a DB), not per-user
// state — see docs/course/04 §4.2 for why per-user state must never live here.

export type Room = {
	id: string;
	name: string;
	focus: string;
	createdBy: string;
	members: string[];
};

export type RoomStats = {
	roomId: string;
	messagesToday: number;
	uptimePct: number;
};

let nextId = 4;

const rooms = new Map<string, Room>([
	[
		'spx-command',
		{
			id: 'spx-command',
			name: 'SPX Command Center',
			focus: '0DTE index options',
			createdBy: 'system',
			members: ['demo-user']
		}
	],
	[
		'swing-desk',
		{
			id: 'swing-desk',
			name: 'Swing Desk',
			focus: 'Multi-day equity swings',
			createdBy: 'system',
			members: []
		}
	],
	[
		'small-account',
		{
			id: 'small-account',
			name: 'Small Account Lab',
			focus: 'Risk-first growth',
			createdBy: 'system',
			members: []
		}
	]
]);

export function listRooms(): Room[] {
	return [...rooms.values()];
}

export function getRoom(id: string): Room | undefined {
	return rooms.get(id);
}

export function roomNameExists(name: string): boolean {
	const normalized = name.trim().toLowerCase();
	return [...rooms.values()].some((room) => room.name.toLowerCase() === normalized);
}

export function createRoom(input: { name: string; focus: string; createdBy: string }): Room {
	const room: Room = {
		id: `room-${nextId++}`,
		name: input.name.trim(),
		focus: input.focus.trim(),
		createdBy: input.createdBy,
		members: [input.createdBy]
	};
	rooms.set(room.id, room);
	return room;
}

/** Toggles membership. Returns the new membership state. */
export function toggleMembership(roomId: string, userId: string): boolean {
	const room = rooms.get(roomId);
	if (!room) throw new Error(`No such room: ${roomId}`);
	const index = room.members.indexOf(userId);
	if (index === -1) {
		room.members.push(userId);
		return true;
	}
	room.members.splice(index, 1);
	return false;
}

/** Batch stats lookup — deterministic pseudo-stats derived from the room id. */
export function statsFor(roomIds: string[]): Map<string, RoomStats> {
	const result = new Map<string, RoomStats>();
	for (const roomId of roomIds) {
		let hash = 0;
		for (const char of roomId) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
		result.set(roomId, {
			roomId,
			messagesToday: 120 + (hash % 880),
			uptimePct: 97 + (hash % 300) / 100
		});
	}
	return result;
}

/** One heartbeat sample for the live ticker. */
export function tickerSample(): { at: Date; spx: number } {
	const base = 5300;
	const wobble = Math.sin(Date.now() / 2000) * 12;
	return { at: new Date(), spx: Math.round((base + wobble) * 100) / 100 };
}
