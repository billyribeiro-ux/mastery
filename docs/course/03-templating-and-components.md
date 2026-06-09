# Module 03 — Templating & Components

> **Level: L2 → L3.** Goal: fluency in Svelte's template language and composition model — snippets,
> render tags, attachments, bindings, control flow, and scoped styling.

## 3.1 Control flow

```svelte
{#if user}
	<p>Hi {user.name}</p>
{:else if guest}
	<p>Welcome, guest</p>
{:else}
	<a href="/login">Sign in</a>
{/if}

{#each items as item, i (item.id)}
	<li>{i + 1}. {item.title}</li>
{:else}
	<li>No items</li>
{/each}
```

**Always key your `{#each}`** with `(item.id)`. The key tells Svelte which DOM node maps to which item
across reorders/insertions/deletes. Without it, Svelte updates by index — fine for static lists, a bug
generator for dynamic ones (lost input focus, mis‑applied transitions, wrong component state).

```svelte
{#key page.url.pathname}
	<Transitioned /> <!-- forcibly recreate when the key changes -->
{/key}
```

`{#await}` is the classic promise block (Module 05 introduces the newer `await` expressions which often
replace it):

```svelte
{#await promise}
	<Spinner />
{:then value}
	{value}
{:catch error}
	<Err {error} />
{/await}
```

## 3.2 Snippets — reusable chunks of markup

Snippets (`{#snippet}` / `{@render}`) replace Svelte 4 slots. A snippet is a first‑class value you can
declare, pass as a prop, and render.

```svelte
{#snippet row(item)}
	<tr><td>{item.name}</td><td>{item.price}</td></tr>
{/snippet}

<table>
	{#each items as item (item.id)}
		{@render row(item)}
	{/each}
</table>
```

### Snippets as props (the slot replacement)

`children` is just the default snippet. Named slots become named snippet props:

```svelte
<!-- Card.svelte -->
<script>
	let { header, children } = $props();
</script>

<article>
	{#if header}<header>{@render header()}</header>{/if}
	{@render children()}
</article>
```

```svelte
<!-- Usage -->
<Card>
	{#snippet header()}<h2>Title</h2>{/snippet}
	<p>Body content (the default children snippet)</p>
</Card>
```

> ✅ **Do** type snippets with parameters: `header: Snippet`, `row: Snippet<[Item]>`.
> 🧠 **Why snippets beat slots:** they're values. You can pass them conditionally, store them in an
> array, choose between them at runtime, and parameterize them — none of which slots allowed.

## 3.3 `{@render}`, `{@const}`, `{@html}`

- **`{@render snippet(args)}`** invokes a snippet. Use `{@render children?.()}` when it may be absent.
- **`{@const}`** declares a local inside a block (the only place to "compute" in markup):
  ```svelte
  {#each rows as row (row.id)}
  	{@const total = row.qty * row.price}
  	<td>{total}</td>
  {/each}
  ```
- **`{@html string}`** injects raw HTML. ⚠️ **Footgun / security:** never pass unsanitized user input —
  it's an XSS vector. Sanitize server‑side.

## 3.4 Bindings (`bind:`)

```svelte
<input bind:value={name} />
<input type="checkbox" bind:checked={agree} />
<select bind:value={choice}>…</select>
<div bind:clientWidth={w} bind:clientHeight={h}></div>
<dialog bind:this={el}></dialog>
<!-- element reference -->
```

`bind:this` gives you the raw DOM node (or component instance) — assign it to `$state()` and read it in
an `$effect`. Dimension bindings (`clientWidth`, etc.) are read‑only and reactive.

## 3.5 Attachments (`{@attach}`) — the modern `use:`

Attachments (Svelte 5.29+) are the successor to actions. An attachment is a function that runs when the
element mounts and returns an optional teardown — but unlike actions, it lives in the reactive graph and
can be created inline with closure over props/state.

```svelte
<script>
	import { tooltip } from '$lib/attachments';
	let label = $state('Hi');
</script>

<button {@attach tooltip(label)}>hover me</button>
```

```js
// $lib/attachments.js
export function tooltip(text) {
	return (node) => {
		const tip = createTip(node, text);
		return () => tip.destroy(); // teardown
	};
}
```

This repo's `SiteHeader.svelte` uses `{@attach headerBehavior}` to wire `matchMedia` + global listeners
with clean teardown — read it as a reference.

> 🧠 **Why attachments over actions:** actions ran once and used an awkward `update` callback to react to
> param changes. Attachments re‑create when their reactive inputs change, compose, and can be spread via
> props. New code should prefer them; `use:` remains for legacy.

## 3.6 Transitions & animations

```svelte
<script>
	import { fade, slide, fly } from 'svelte/transition';
	import { flip } from 'svelte/animate';
</script>

{#if open}
	<div transition:slide={{ duration: 200 }}>panel</div>
{/if}

{#each list as item (item.id)}
	<li animate:flip={{ duration: 200 }}>{item.name}</li>
{/each}
```

- `transition:` runs on enter **and** leave; `in:`/`out:` for asymmetric effects.
- `animate:flip` smoothly moves keyed items when a list reorders (requires a keyed `{#each}`).
- Always pair motion with `@media (prefers-reduced-motion: reduce)` — this repo zeroes transition
  durations under that query everywhere.

## 3.7 `class` and `style` directives

Svelte 5 accepts arrays/objects for `class` (clsx‑style), which this repo uses heavily:

```svelte
<button class={['btn', variant, size, fullWidth && 'full', className]}>…</button>
<span class:active={isActive} class:disabled></span>
<div style:color style:--accent={accent}></div>
```

## 3.8 `<svelte:*>` special elements

- `<svelte:head>` — inject into `<head>` (titles, meta). The repo's `Seo.svelte` centralizes this.
- `<svelte:window>` / `<svelte:document>` / `<svelte:body>` — declarative global listeners & bindings
  with automatic cleanup (`<svelte:window bind:scrollY={y} onkeydown={…} />`).
- `<svelte:element this={tag}>` — render a dynamic tag (the repo's `Card.svelte` renders `div`/`li`/
  `article` from a prop).
- `<svelte:boundary>` — error/pending boundary (Module 05).

> Note: `<svelte:component>` and `<svelte:self>` are **legacy** in runes mode — components are dynamic
> by default (`<Thing />` where `Thing` is a variable), and self‑reference uses the imported name.

## 3.9 Scoped styles

`<style>` in a component is **scoped** by default (Svelte adds a hashed class). Reach out deliberately:

```svelte
<style>
	p {
		color: var(--ink);
	} /* scoped to this component */
	:global(body.modal-open) {
		overflow: hidden;
	} /* explicit global */
</style>
```

Use `:global(...)` for third‑party DOM you don't author, and CSS custom properties (`--token`) as the
themable seam — exactly the token system in `src/lib/styles/tokens.css`.

## Exercises

1. Convert a component using named slots to named snippet props. Make one slot parameterized
   (`Snippet<[Item]>`) and render it inside an `{#each}`.
2. Write a `clickOutside` **attachment** that calls a callback when the user clicks outside the node,
   with proper teardown. Use it to close a menu.
3. Build a list with `animate:flip` + a keyed `{#each}`; shuffle it and watch items glide. Remove the
   key and explain what breaks.

## Mastery check

- Why must `{#each}` be keyed for dynamic lists? Name two concrete bugs from missing keys.
- What can a snippet do that a Svelte 4 slot could not?
- How do attachments differ from actions, and why are they preferred for new code?
- What's the difference between a scoped selector and `:global(...)`, and when do you need each?

Next: **[Module 04 — Shared Reactive State →](./04-shared-reactive-state.md)**
</content>
