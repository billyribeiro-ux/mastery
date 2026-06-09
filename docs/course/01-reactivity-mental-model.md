# Module 01 — The Reactivity Mental Model

> **Level: L1 → L2.** Goal: understand what Svelte _is_ — a compiler that produces fine‑grained,
> signal‑based reactivity — so that every rune later makes sense as a consequence, not a rule to memorize.

If you internalize one module deeply, make it this one. Engineers who struggle with Svelte 5 almost
always have the wrong mental model. Get the model right and the API becomes obvious.

## 1.1 Svelte is a compiler

React, Vue, and friends ship a runtime that interprets your component tree on every render. **Svelte
is a compiler.** Your `.svelte` file is _transformed at build time_ into small, direct JavaScript that
surgically updates the DOM. There is no virtual DOM and no per‑render diffing.

```svelte
<script>
	let count = $state(0);
</script>

<button onclick={() => count++}>{count}</button>
```

The compiler sees that the button's text depends on `count`, and emits code that updates _only that
text node_ when `count` changes. Nothing else re‑runs. This is **fine‑grained reactivity**.

> 🧠 **Why it matters:** In a VDOM framework, "what re‑renders" is a runtime question you manage with
> memoization. In Svelte, it's a _compile‑time_ fact derived from which signals an expression reads.
> You don't optimize re‑renders; there are no re‑renders to optimize.

## 1.2 Signals: the unit of reactivity

Under the hood, Svelte 5 is built on **signals** — reactive cells that track who reads them and notify
those readers when they change. You never instantiate a signal directly; **runes** are the compiler‑
level syntax that create and read them.

There are three kinds of reactive primitive, and every rune is one of them:

| Primitive   | Rune               | Behavior                                                         |
| ----------- | ------------------ | ---------------------------------------------------------------- |
| **Source**  | `$state`, `$props` | A writable value. The root of a dependency graph.                |
| **Derived** | `$derived`         | A pure computation of other signals. Lazy, cached, auto‑tracked. |
| **Effect**  | `$effect`          | A side effect that re‑runs when its tracked dependencies change. |

The graph is: **sources → deriveds → effects (and the DOM).** Change a source; every dependent derived
recomputes (lazily) and every dependent effect re‑runs (after a microtask).

```text
        ┌───────────┐        ┌──────────────┐        ┌───────────┐
state → │  source   │ ─────▶ │   derived     │ ─────▶ │  effect   │ → DOM
        └───────────┘        └──────────────┘        └───────────┘
                   (reads tracked automatically at runtime)
```

## 1.3 Automatic dependency tracking

You never declare dependencies. When a derived or effect _runs_, Svelte records every signal it reads.
Those become its dependencies. Read a different set next time? The dependency set updates.

```svelte
<script>
	let width = $state(10);
	let height = $state(5);
	let showArea = $state(true);

	// Depends on showArea always, and on width/height ONLY when showArea is true.
	let label = $derived(showArea ? `area: ${width * height}` : 'hidden');
</script>
```

When `showArea` is `false`, changing `width` does **not** recompute `label` — it isn't a dependency in
that branch. This dynamic, read‑based tracking is more precise than dependency arrays you maintain by
hand (and impossible to get out of sync).

> ⚠️ **Footgun:** Tracking happens only for signals read _synchronously_ during the run. A value read
> after an `await`, or inside a `setTimeout`, is **not** tracked. (Module 05 covers the async story,
> which changes this for `await` specifically.)

## 1.4 Push‑pull: lazy deriveds, eager effects

`$derived` is **pull‑based and lazy**: it doesn't recompute when its inputs change — it marks itself
_dirty_ and recomputes only when something _reads_ it. Reads are memoized, so reading the same derived
ten times in one tick computes once.

`$effect` is **push‑based**: when a dependency changes, the effect is scheduled to re‑run (batched, in
a microtask after DOM updates).

> 🧠 **Why:** Laziness means a derived that nothing currently reads costs nothing. Eagerness for
> effects means side effects (DOM work, network, logging) actually fire. Matching the right primitive
> to the job is the core L2→L3 skill — and the answer is almost always "compute with `$derived`, not
> `$effect`."

## 1.5 Deep reactivity via proxies

`$state` doesn't just track reassignment — for objects and arrays it returns a **deep proxy**, so
mutating nested properties is reactive:

```svelte
<script>
	let todos = $state([{ text: 'learn signals', done: false }]);

	function toggle(i) {
		todos[i].done = !todos[i].done; // reactive — proxy traps the set
		todos.push({ text: 'new', done: false }); // reactive — array methods work
	}
</script>
```

This is why you write plain mutations instead of immutable updates. (Module 02 covers `$state.raw`
for when you _don't_ want a proxy.)

## 1.6 Runes mode

Runes (`$state`, `$derived`, …) are the Svelte 5 reactivity syntax. This repo forces **runes mode**:

```js
// svelte.config.js
compilerOptions: {
	runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true);
}
```

That means your code is always runes (no Svelte 4 `let`‑is‑reactive or `$:` labels), while third‑party
components in `node_modules` keep their own mode. In Svelte 6 runes will be the default and this
override can go away.

> ✅ **Do** think "what is the source of truth, and what derives from it?" before writing a component.
> ❌ **Don't** reach for `$effect` to keep one piece of state in sync with another — that's a derived.

## Exercises

1. Draw the source→derived→effect graph for a component with `first`, `last` state and a `fullName`
   derived rendered in the DOM. What runs when `first` changes? When `last` changes?
2. Predict: with `showArea = false`, does mutating `width` recompute `label` in §1.3? Verify with
   `$inspect` (Module 02).
3. Explain, in one sentence each, why deriveds are lazy and effects are eager.

## Mastery check

- "Svelte has no virtual DOM." What replaces it, and what's the consequence for performance work?
- How does Svelte know an effect's dependencies without you listing them?
- What's the difference between a value being _dirty_ and a value being _recomputed_?
- Why does `todos[i].done = true` trigger an update when `todos` is a plain array literal in source?

Next: **[Module 02 — Runes, in Depth →](./02-runes-deep-dive.md)**
</content>
