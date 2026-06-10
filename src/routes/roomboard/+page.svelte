<script lang="ts">
	import { Badge, Button, Card, Section } from '$lib/components/ui';
	import { createRoom, getRooms, getRoomStats, getTicker, toggleJoin } from './data.remote';

	const ticker = getTicker();

	let toastMessage = $state('');
	let joining = $state<string | null>(null);

	async function onToggleJoin(roomId: string) {
		joining = roomId;
		try {
			const { joined } = await toggleJoin(roomId);
			toastMessage = joined ? 'Joined the room.' : 'Left the room.';
		} catch {
			toastMessage = 'Something went wrong — try again.';
		} finally {
			joining = null;
		}
	}
</script>

<Section
	eyebrow="Capstone"
	title="RoomBoard"
	lead="Every remote-function flavor on one page: query, query.batch, query.live, form, and command."
>
	<svelte:boundary>
		{@const sample = await ticker}
		<div class="ticker" aria-live="polite">
			<Badge tone={ticker.connected ? 'gold' : 'neutral'}>
				{ticker.connected ? 'Live' : 'Reconnecting…'}
			</Badge>
			<span class="ticker-value">SPX {sample.spx}</span>
			<span class="ticker-time">{sample.at.toLocaleTimeString()}</span>
			{#if !ticker.connected}
				<Button size="sm" variant="ghost" onclick={() => ticker.reconnect()}>Reconnect</Button>
			{/if}
		</div>

		<ul class="room-grid">
			{#each await getRooms() as room (room.id)}
				{@const stats = await getRoomStats(room.id)}
				{@const isMember = room.members.includes('demo-user')}
				<Card as="li">
					<article class="room">
						<header class="room-head">
							<h3>{room.name}</h3>
							<Badge tone={isMember ? 'gold' : 'neutral'}>
								{room.members.length}
								{room.members.length === 1 ? 'member' : 'members'}
							</Badge>
						</header>
						<p class="room-focus">{room.focus}</p>
						<p class="room-stats">
							{stats.messagesToday} messages today · {stats.uptimePct.toFixed(2)}% uptime
						</p>
						<Button
							size="sm"
							variant={isMember ? 'ghost' : 'primary'}
							disabled={joining === room.id}
							onclick={() => onToggleJoin(room.id)}
						>
							{joining === room.id ? 'Working…' : isMember ? 'Leave room' : 'Join room'}
						</Button>
					</article>
				</Card>
			{/each}
		</ul>

		<form
			class="create-room"
			{...createRoom.enhance(async (form) => {
				try {
					if (await form.submit()) {
						form.element.reset();
						toastMessage = 'Room created.';
					} else {
						toastMessage = 'Please fix the highlighted fields.';
					}
				} catch {
					toastMessage = 'Something went wrong — try again.';
				}
			})}
		>
			<h3>Open a new room</h3>

			<label>
				<span>Room name</span>
				<input {...createRoom.fields.name.as('text')} placeholder="Futures War Room" />
				{#each createRoom.fields.name.issues() ?? [] as issue (issue.message)}
					<p class="issue">{issue.message}</p>
				{/each}
			</label>

			<label>
				<span>Focus</span>
				<input {...createRoom.fields.focus.as('text')} placeholder="ES and NQ futures" />
				{#each createRoom.fields.focus.issues() ?? [] as issue (issue.message)}
					<p class="issue">{issue.message}</p>
				{/each}
			</label>

			<Button type="submit" disabled={createRoom.pending > 0}>
				{createRoom.pending > 0 ? 'Creating…' : 'Create room'}
			</Button>
		</form>

		{#if toastMessage}
			<p class="toast" role="status">{toastMessage}</p>
		{/if}

		{#snippet pending()}
			<p class="loading">Loading the trading floor…</p>
		{/snippet}

		{#snippet failed(_error, reset)}
			<div class="failed">
				<p>The board hit turbulence.</p>
				<Button variant="ghost" onclick={reset}>Try again</Button>
			</div>
		{/snippet}
	</svelte:boundary>
</Section>

<style>
	.ticker {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-6);
	}

	.ticker-value {
		font-family: var(--font-family-display);
		font-size: var(--font-size-step-1);
		font-weight: 750;
		color: var(--color-brand-gold-strong);
	}

	.ticker-time {
		font-size: var(--font-size-step--1);
		color: var(--color-text-tertiary);
	}

	.room-grid {
		list-style: none;
		margin: 0 0 var(--space-8);
		padding: 0;
		display: grid;
		gap: var(--space-4);
	}

	.room {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
	}

	.room-head {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.room-head h3 {
		margin: 0;
		font-size: var(--font-size-step-1);
		color: var(--color-text-primary);
	}

	.room-focus {
		margin: 0;
		line-height: 1.6;
		color: var(--color-text-secondary);
	}

	.room-stats {
		margin: 0;
		font-size: var(--font-size-step--1);
		color: var(--color-text-tertiary);
	}

	.create-room {
		display: grid;
		gap: var(--space-4);
		max-width: 28rem;
		padding: var(--space-6);
		border-radius: var(--radius-lg);
		border: 1px solid var(--color-border-neutral);
		background: var(--color-surface-panel);
	}

	.create-room h3 {
		margin: 0;
		font-size: var(--font-size-step-1);
		color: var(--color-text-primary);
	}

	label {
		display: grid;
		gap: var(--space-2);
		color: var(--color-text-secondary);
	}

	input {
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-md);
		border: 1px solid var(--color-border-neutral);
		background: var(--color-surface-soft);
		color: var(--color-text-primary);
		font: inherit;
	}

	input:focus-visible {
		outline: none;
		border-color: var(--color-brand-gold-strong);
	}

	.issue {
		margin: 0;
		font-size: var(--font-size-step--1);
		color: #e2655f;
	}

	.toast {
		margin: var(--space-4) 0 0;
		color: var(--color-brand-gold-strong);
	}

	.loading,
	.failed p {
		margin: 0;
		color: var(--color-text-secondary);
	}

	.failed {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
	}

	@media (min-width: 48rem) {
		.room-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
</style>
