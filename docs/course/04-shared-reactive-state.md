# Module 04 — Shared Reactive State

> **Level: L3.** Goal: model state that outlives a single component — correctly, and without the SSR
> footguns that bite teams shipping to a server.

## 4.1 `.svelte.js` / `.svelte.ts` — runes outside components

Runes work in any `.svelte.js`/`.svelte.ts` module. This is how you extract reactive logic and build
shared stores _without_ the legacy store API.

```ts
// src/lib/state/counter.svelte.ts
export function createCounter(initial = 0) {
	let count = $state(initial);
	return {
		get count() {
			return count;
		},
		increment() {
			count++;
		}
	};
}
```

> ⚠️ **Footgun:** you can't `export let count = $state(0)` and have importers see updates — exporting a
> reassignable binding doesn't share the signal. Export an **object with getters** (above), or a class
> instance, so consumers read the live signal through a property access.

### Reactive classes — the scalable pattern

```ts
// src/lib/state/cart.svelte.ts
class Cart {
	items = $state<CartItem[]>([]);
	total = $derived(this.items.reduce((s, i) => s + i.price * i.qty, 0));
	add(item: CartItem) {
		this.items.push(item);
	}
}
export const cart = new Cart();
```

Components import `cart` and read `cart.total`. Clean, typed, testable.

## 4.2 The module‑state SSR footgun (critical)

On a server, **module scope is shared across every request and user.** A module‑level
`export const cart = new Cart()` becomes one cart for the entire server — a catastrophic data leak.

> ⚠️ **Footgun — never put per‑user/request state in a shared module on the server.**

- **Component‑level** `$state` is safe (created per render).
- **Per‑request** server state belongs in `event.locals` (set in `hooks.server.ts`), not module scope.
- Module‑level singletons are fine only for **client‑only** state, or genuinely global immutable config.

This is _the_ distinction that separates L3 from L2: in SvelteKit, where state lives determines who can
see it. (Full treatment: [State management](https://svelte.dev/docs/kit/state-management).)

## 4.3 Context — scoped sharing without prop drilling

Context binds a value to a component subtree. Combine it with runes for **per‑instance shared state**
that's also SSR‑safe (created during render, not at module load):

```svelte
<!-- Provider near the top of a subtree -->
<script lang="ts">
	import { setContext } from 'svelte';
	import { Cart } from '$lib/state/cart.svelte';
	const cart = new Cart();
	setContext('cart', cart);
</script>
```

```svelte
<!-- Any descendant -->
<script lang="ts">
	import { getContext } from 'svelte';
	const cart = getContext<Cart>('cart');
</script>

<p>{cart.total}</p>
```

> 🧠 **Why context fixes the SSR footgun:** the instance is created inside a component during a request,
> so each request gets its own. Use a typed key helper (`const KEY = Symbol()` + wrapper functions) for
> safety. `setContext` must be called during component initialization, not later.

## 4.4 Reactive built‑ins (`svelte/reactivity`)

Plain `Map`/`Set`/`Date`/`URL` aren't reactive even inside `$state`. Svelte ships reactive versions:

```ts
import { SvelteMap, SvelteSet, SvelteDate, SvelteURL } from 'svelte/reactivity';

const selected = new SvelteSet<string>();
selected.add(id); // reactive — UI reading selected.has(id) updates
```

And `svelte/reactivity/window` exposes reactive `innerWidth`, `scrollY`, `online`, etc.:

```svelte
<script>
	import { innerWidth } from 'svelte/reactivity/window';
</script>

{#if innerWidth.current < 768}<MobileNav />{/if}
```

This repo mirrors a breakpoint ladder in `src/lib/styles/breakpoints.ts` for `matchMedia` use — the same
idea, app‑specific.

## 4.5 Legacy stores — interop, not greenfield

The Svelte 4 store contract (`writable`, `readable`, `derived`, `$store` auto‑subscription) still works
and many libraries expose stores. You can read any store with the `$` prefix in a component. But for new
app state, **prefer runes** (`$state` in `.svelte.ts`): no manual subscription, better types, finer
granularity.

```ts
// Bridging a store into runes if you must
import { fromStore } from 'svelte/store';
const count = fromStore(someStore); // count.current is reactive
```

## Exercises

1. Build a `Cart` class in `cart.svelte.ts` with `items`, derived `total` and `count`, `add`/`remove`.
   Provide it two ways: (a) a module singleton, (b) via context. Explain which is safe to render on the
   server and why.
2. Demonstrate the module‑state leak: put a `user` in module scope, set it in a server `load`, and show
   how request B can see request A's user. Then fix it with `locals`.
3. Replace a plain `Set` used for row selection with `SvelteSet` and confirm the UI now reacts.

## Mastery check

- Why can't you share state by `export let x = $state(...)`? What's the correct export shape?
- Precisely why is module‑scoped mutable state dangerous on the server but fine on the client?
- How does context make shared state SSR‑safe, and when must `setContext` be called?
- When would you still reach for a legacy store in 2026?

Next: **[Module 05 — Async Svelte →](./05-async-svelte.md)**
</content>
