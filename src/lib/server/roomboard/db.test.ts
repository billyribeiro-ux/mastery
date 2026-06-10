import { describe, expect, it } from 'vitest';

import {
	createRoom,
	getRoom,
	listRooms,
	roomNameExists,
	statsFor,
	tickerSample,
	toggleMembership
} from './db';

describe('roomboard db', () => {
	it('seeds the three launch rooms', () => {
		const ids = listRooms().map((room) => room.id);
		expect(ids).toEqual(expect.arrayContaining(['spx-command', 'swing-desk', 'small-account']));
	});

	it('detects duplicate names case-insensitively', () => {
		expect(roomNameExists('spx command center')).toBe(true);
		expect(roomNameExists('Definitely Not A Room')).toBe(false);
	});

	it('creates a room owned and joined by its creator', () => {
		const room = createRoom({ name: 'Test Pit', focus: 'Testing', createdBy: 'tester' });
		expect(getRoom(room.id)?.members).toEqual(['tester']);
		expect(roomNameExists('test pit')).toBe(true);
	});

	it('toggleMembership joins then leaves', () => {
		expect(toggleMembership('swing-desk', 'tester')).toBe(true);
		expect(getRoom('swing-desk')?.members).toContain('tester');
		expect(toggleMembership('swing-desk', 'tester')).toBe(false);
		expect(getRoom('swing-desk')?.members).not.toContain('tester');
	});

	it('toggleMembership throws on unknown rooms', () => {
		expect(() => toggleMembership('nope', 'tester')).toThrow(/No such room/);
	});

	it('statsFor returns deterministic stats for every requested id', () => {
		const stats = statsFor(['spx-command', 'swing-desk']);
		expect(stats.size).toBe(2);
		const spx = stats.get('spx-command');
		expect(spx?.messagesToday).toBeGreaterThanOrEqual(120);
		expect(spx?.uptimePct).toBeGreaterThanOrEqual(97);
		expect(statsFor(['spx-command']).get('spx-command')).toEqual(spx);
	});

	it('tickerSample stays near the SPX base', () => {
		const sample = tickerSample();
		expect(sample.at).toBeInstanceOf(Date);
		expect(sample.spx).toBeGreaterThan(5280);
		expect(sample.spx).toBeLessThan(5320);
	});
});
