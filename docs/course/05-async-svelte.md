# Module 05 — Async Svelte

> **Level: L3 → L4.** Goal: master Svelte's **experimental async** model — `await` in components,
> boundaries, coordinated updates, and the primitives (`$effect.pending`, `settled`, `fork`) that make
> async UI correct. This is the foundation remote functions are built on. Reference:
> [`await`](https://svelte.dev/docs/svelte/await-expressions), [`<svelte:boundary>`](https://svelte.dev/docs/svelte/svelte-boundary).

> ⚠️ **Experimental.** Opt in via `compilerOptions.experimental.async: true`. The flag will be removed
> in Svelte 6; details may change before then. Remote functions (Modules 08–11) build directly on this.

## 5.1 `await` in three new places

As of **Svelte 5.36**, `await` works:

- at the top level of a component's `<script>`,
- inside `$derived(...)`,
- directly in markup.

```svelte
<script>
	let a = $state(1);
	let b = $state(2);

	async function add(a, b) {
		await new Promise((f) => setTimeout(f, 500));
		return a + b;
	}
</script>

<input type="number" bind:value={a} />
<input type="number" bind:value={b} />

<p>{a} + {b} = {await add(a, b)}</p>
```

```js
// svelte.config.js
export default {
	compilerOptions: {
		experimental: { async: true }
	}
};
```

## 5.2 Synchronized updates — no torn UI

This is the headline feature. When an `await` expression depends on state, the UI does **not** update
until the async work resolves — so you never see an inconsistent intermediate frame.

Increment `a` from `1` to `2` in §5.1 and the paragraph does **not** flash `2 + 2 = 3`. It stays on the
old value until `add(2, 2)` resolves, then jumps straight to `2 + 2 = 4`. Updates can overlap: a fast
update can paint while an earlier slow one is still in flight.

> 🧠 **Why this is a big deal:** hand‑rolled async UIs constantly "tear" — the label updates before the
> derived total does. Svelte coordinates the whole update so dependent values change together.

## 5.3 Concurrency and waterfalls

Independent `await` expressions in markup run **in parallel**:

```svelte
<p>{await one(x)}</p><p>{await two(y)}</p> <!-- runs concurrently with one(x) -->
```

But sequential awaits in a `<script>` or async function run sequentially, like any JS. And dependent
deriveds serialize on first creation:

```js
let a = $derived(await one(x));
let b = $derived(await two(y)); // not created until `a` resolves the first time
```

Svelte warns you about this with [`await_waterfall`](https://svelte.dev/docs/svelte/runtime-warnings#Client-warnings-await_waterfall).
Fix waterfalls by kicking off independent work together (e.g. `Promise.all`, or independent markup
expressions) rather than chaining.

> ⚠️ **Footgun:** tracking still only sees values read **synchronously, before the first `await`.** A
> dependency read _after_ an `await` won't re‑trigger the expression. Read your reactive inputs up top.

## 5.4 Pending UI — `<svelte:boundary>` + `pending`

A boundary's `pending` snippet shows while the `await`s inside it first resolve:

```svelte
<svelte:boundary>
	<p>{await delayed('hello!')}</p>

	{#snippet pending()}
		<p>loading…</p>
	{/snippet}
</svelte:boundary>
```

Key rule: `pending` shows on **first** creation only. **Subsequent** updates are globally coordinated
(§5.2) and do _not_ re‑show `pending`. For ongoing async (e.g. "revalidating") use `$effect.pending()`.

## 5.5 `$effect.pending()` and `settled()`

- **`$effect.pending()`** → the number of async updates currently in flight inside the current boundary.
  Render a subtle "updating…" indicator without fl\*ashing the pending fallback:
  ```svelte
  {#if $effect.pending()}<Spinner inline />{/if}
  ```
- **`settled()`** (from `svelte`) → a promise that resolves when the current update fully completes.
  Pair with `tick()` to make a flag visible _before_ the work, then flip it after:

  ```js
  import { tick, settled } from 'svelte';

  async function onclick() {
  	updating = true;
  	await tick(); // ensure `updating` paints before the heavy update batches with it
  	color = 'octarine';
  	answer = 42;
  	await settled(); // wait until everything affected by those changes applied
  	updating = false;
  }
  ```

## 5.6 Error handling — `failed` / `onerror`

Errors thrown inside `await` expressions bubble to the nearest boundary. Provide recovery UI and/or
reporting:

```svelte
<svelte:boundary onerror={(e) => report(e)}>
	<FlakyComponent />

	{#snippet failed(error, reset)}
		<p>Something broke.</p>
		<button onclick={reset}>try again</button>
	{/snippet}
</svelte:boundary>
```

- `failed(error, reset)` renders after an error; `reset()` recreates the boundary's contents.
- `onerror(error, reset)` is the hook for logging or lifting error/reset state outside the boundary.

> ⚠️ **Footgun:** boundaries catch errors during **rendering and effects** — _not_ errors thrown in
> event handlers, `setTimeout`, or detached async. Handle those with `try/catch` at the call site.

> 🔬 **Internals — SSR & `transformError` (5.51+):** by default a render error fails SSR entirely. With
> a `failed` snippet you can recover on the server via a `transformError` function passed to
> `render(...)`. You rarely call `render` directly — SvelteKit wires this through the
> [`handleError`](https://svelte.dev/docs/kit/hooks#Shared-hooks-handleError) hook. Never leak raw
> `error.message`/`stack` to the client; redact in `transformError`/`handleError`.

## 5.7 `fork()` — speculative work (5.42+)

`fork()` runs `await` work you _expect_ to need soon, so it's ready instantly when committed. It's how
frameworks implement preloading on hover/focus:

```svelte
<script>
	import { fork } from 'svelte';
	let open = $state(false);
	/** @type {import('svelte').Fork | null} */
	let pending = null;

	const preload = () => (pending ??= fork(() => (open = true)));
	const discard = () => (pending?.discard(), (pending = null));
</script>

<button
	onpointerenter={preload}
	onpointerleave={discard}
	onclick={() => {
		pending?.commit();
		pending = null;
		open = true;
	}}>open</button
>

{#if open}<Menu />{/if}
<!-- its async work begins as soon as the fork is created -->
```

`commit()` applies the speculative state; `discard()` throws it away. This is an L6+ optimization — know
it exists; reach for it when measured latency on intent‑to‑navigate matters.

## 5.8 Async SSR

Svelte supports async SSR: `const { head, body } = await render(App)`. If a boundary with a `pending`
snippet is hit during SSR, the pending UI renders and the rest is deferred; awaits _outside_ pending
boundaries resolve before `render` returns. In SvelteKit this is automatic.

## Exercises

1. Build a component with two independent `await` expressions in markup; confirm they run concurrently
   (add `console.time`). Then chain them through dependent deriveds and observe the `await_waterfall`
   warning. Fix it.
2. Add a `pending` boundary for first load and a `$effect.pending()` inline spinner for subsequent
   updates. Verify the fallback shows only once.
3. Wrap a flaky component in a boundary with `failed`+`reset` and an `onerror` that logs. Throw from
   render vs. from an event handler; explain why only one is caught.

## Mastery check

- What does "synchronized updates" prevent, concretely? Walk through the `2 + 2` example.
- When are two awaits concurrent vs. sequential? How do you detect and fix a waterfall?
- `pending` vs `$effect.pending()` vs `failed` — when does each render?
- Which errors do boundaries _not_ catch, and how must you handle those?
- What problem does `fork()` solve, and what do `commit`/`discard` do?

Next: **[Module 06 — SvelteKit Foundations →](./06-sveltekit-foundations.md)**
</content>
