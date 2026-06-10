# Module 02 — Runes, in Depth

> **Level: L2.** Goal: complete command of every rune and its sharp edges. Reference:
> [What are runes?](https://svelte.dev/docs/svelte/what-are-runes) and the per‑rune docs.

Runes are compiler keywords (they start with `$`, take arguments, and have no import). They are valid
only in `.svelte`, `.svelte.js`, and `.svelte.ts` files. This module is the API, but with the _why_.

## 2.1 `$state` — sources of truth

```js
let count = $state(0);
let user = $state({ name: 'Ada', roles: ['admin'] });
```

Reassign or mutate; both are reactive (objects/arrays become deep proxies — §1.5).

### `$state.raw` — opt out of deep proxying

For large, immutable, or externally‑owned data, deep proxying is wasted work. `$state.raw` is reactive
on **reassignment only**:

```js
let rows = $state.raw(hugeDataset); // mutating rows[0].x does nothing
rows = [...rows, newRow]; // reassignment is reactive
```

> 🔬 **Internals:** the proxy intercepts every nested get/set to wire up fine‑grained tracking. For a
> 50k‑row table you never mutate in place, that's pure overhead — `$state.raw` skips it.

### `$state.snapshot` — hand a plain object to non‑Svelte code

```js
const plain = $state.snapshot(user); // structured-clone, no proxy
thirdPartyLib(plain);
analytics.track('save', $state.snapshot(form));
```

Pass a proxy to a library that does `JSON.stringify`, `structuredClone`, or identity checks and you'll
get surprises; snapshot first.

### State in classes

`$state` works as a class field, which is the idiomatic way to build reactive models:

```js
class Counter {
	count = $state(0);
	get doubled() {
		return this.count * 2; // a getter over $state is effectively derived
	}
	increment = () => this.count++;
}
```

> ⚠️ **Footgun:** destructuring breaks reactivity. `const { count } = counter` copies the _value_, not
> the signal. Keep the object/instance intact and read `counter.count` at the use site.

## 2.2 `$derived` — computed values

```js
let total = $derived(price * quantity);
```

The expression must be **pure** (no side effects, no mutation). It's lazy and memoized (§1.4).

### `$derived.by` — multi‑statement deriveds

When the computation needs more than an expression:

```js
let stats = $derived.by(() => {
	let sum = 0;
	for (const n of numbers) sum += n;
	return { sum, avg: sum / numbers.length };
});
```

`$derived(x)` is exactly sugar for `$derived.by(() => x)`.

### Deriveds are writable (temporarily)

You may reassign a `$derived` to an optimistic value; it reverts to the computed value when a
dependency next changes. This underpins optimistic UI:

```svelte
<script>
	let { likes } = $props();
	let optimistic = $derived(likes);
</script>

<button
	onclick={() => {
		optimistic += 1;
		like();
	}}>{optimistic}</button
>
```

> ✅ **Do** prefer `$derived` over `$effect`+`$state` to compute values. It's less code, can't desync,
> and is lazy.

## 2.3 `$effect` — synchronizing with the outside world

Effects run **after the DOM updates**, batched in a microtask, and re‑run when tracked deps change.
Use them only for things _outside_ the reactive graph: DOM measurement, canvas, timers, subscriptions,
analytics.

```svelte
<script>
	let { src } = $props();
	let canvas = $state();

	$effect(() => {
		const ctx = canvas.getContext('2d');
		drawImage(ctx, src); // reads `src` → re-runs when src changes

		return () => ctx.clearRect(0, 0, canvas.width, canvas.height); // teardown
	});
</script>
```

Return a **teardown** function; it runs before the next run and on destroy.

### Tracking rules (the #1 source of effect bugs)

Only values read **synchronously** are tracked. And only values you actually _read_ — not values you
only _write_.

```js
$effect(() => {
	console.log(a); // tracked
	const later = await fetchThing(); // anything read after await is NOT tracked
	untrack(() => log(b)); // explicitly read b WITHOUT tracking it
});
```

`untrack` (imported from `svelte`) reads a signal without subscribing — essential when you want an
effect to fire on `a` but merely _use_ the current `b`.

### Variants

- **`$effect.pre`** — runs _before_ the DOM updates (for measuring scroll position before a list grows).
- **`$effect.root`** — creates a non‑tracked scope you tear down manually; for effects that outlive a
  component (rare; mostly library code).
- **`$effect.tracking()`** — `true` if currently inside a tracking context.
- **`$effect.pending()`** — count of in‑flight async updates (Module 05).

> ⚠️ **Footgun — the effect/state loop:** writing state inside an effect that the same effect reads
> creates an infinite loop. If you find yourself mirroring one state into another via an effect, you
> wanted a `$derived`.

> 🧠 **The L7 heuristic:** _Deriveds describe, effects act._ If the result is a value, derive it. If the
> result is a change to something Svelte doesn't own, effect it.

## 2.4 `$props` — the component's inputs

```svelte
<script>
	let {
		variant = 'primary', // default
		size = 'md',
		class: className, // rename reserved word
		children, // a Snippet (Module 03)
		...rest // everything else
	} = $props();
</script>
```

Props are reactive: when a parent passes a new value, the child sees it. Fully‑typed in TS:

```svelte
<script lang="ts">
	import type { Snippet } from 'svelte';
	type Props = {
		variant?: 'primary' | 'ghost';
		onclick?: (e: MouseEvent) => void;
		children: Snippet;
	};
	let { variant = 'primary', onclick, children }: Props = $props();
</script>
```

This is exactly the pattern used throughout this repo's `src/lib/components/ui` (see `Button.svelte`).

- **`$props.id()`** — a unique, SSR‑stable id per component instance, ideal for `for`/`aria‑controls`
  wiring.

> ❌ **Don't** mutate props. They're inputs. To derive from a prop, use `$derived`; to make a prop
> two‑way, see `$bindable`.

## 2.5 `$bindable` — opt a prop into two‑way binding

By default props flow down. `$bindable` lets a parent `bind:` to a child prop:

```svelte
<!-- TextInput.svelte -->
<script>
	let { value = $bindable('') } = $props();
</script>

<input bind:value />
```

```svelte
<!-- Parent -->
<TextInput bind:value={name} />
```

> ✅ **Do** keep `$bindable` rare and intentional. Most "two‑way" needs are better served by passing a
> value down and an `onchange` callback up — explicit data flow is easier to reason about.

## 2.6 `$inspect` — reactive console.log

```svelte
<script>
	let count = $state(0);
	$inspect(count); // logs on every change, with the new value
	$inspect(count).with((type, c) => {
		if (type === 'update') debugger;
	});
</script>
```

`$inspect` is **dev‑only** (compiled out of production) and, unlike `console.log`, re‑fires whenever
the tracked value changes. `$inspect.trace()` (inside a function/effect) logs _why_ it re‑ran.

## 2.7 `$host` — custom elements

Inside a component compiled as a custom element, `$host()` returns the host element — used to dispatch
DOM events from a web component. Niche; you'll know when you need it (Module 03's custom‑elements note).

## Exercises

1. Refactor a component that uses `$effect` to copy `propA` into `localState` so it uses `$derived`.
   Explain why the effect version could show a stale value for one tick.
2. Build a `Counter` _class_ in a `.svelte.ts` module with `count`, a `doubled` getter, and
   `increment`. Import it into a component. Then break it by destructuring, and explain the breakage.
3. Use `$state.raw` for a 10k‑item array and measure the difference when appending vs. a proxied array.
4. Wire a label to an input using `$props.id()` so two instances on one page don't collide.

## Mastery check

- When is `$state.raw` the right call, and what do you lose?
- Why must `$derived` expressions be pure? What breaks if they aren't?
- Give the precise tracking rule for `$effect`. Where does `untrack` fit?
- Why is "derive, don't effect" the single most important runes heuristic?
- What does `$inspect` do that `console.log` cannot, and why is it free in production?

Next: **[Module 03 — Templating & Components →](./03-templating-and-components.md)**
</content>
