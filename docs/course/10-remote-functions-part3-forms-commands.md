# Module 10 — Remote Functions III: Forms & Commands

> **Level: L5 → L6.** Goal: master the write side — the `form` flavor (fields, validation, issues,
> `enhance` + the June‑2026 `submit()` API) and `command` for non‑form mutations. Reference:
> [Remote functions](https://svelte.dev/docs/kit/remote-functions), [_June 2026_](https://svelte.dev/blog/whats-new-in-svelte-june-2026).

## 10.1 `form` — schema‑validated, progressively‑enhanced mutations

`form` takes a Standard Schema and a handler. It returns a **form object** you spread onto a `<form>`;
SvelteKit handles enhanced _and_ non‑enhanced (no‑JS) submissions automatically.

```ts
// src/routes/blog/data.remote.ts
import * as v from 'valibot';
import { form, error, redirect } from '@sveltejs/kit';
import * as db from '$lib/server/database';

export const createPost = form(
	v.object({
		title: v.pipe(v.string(), v.nonEmpty()),
		content: v.pipe(v.string(), v.nonEmpty())
	}),
	async ({ title, content }) => {
		const { locals } = getRequestEvent();
		if (!locals.user) error(401, 'Unauthorized');

		const slug = title.toLowerCase().replace(/ /g, '-');
		await db.sql`INSERT INTO post (slug, title, content) VALUES (${slug}, ${title}, ${content})`;
		redirect(303, `/blog/${slug}`);
	}
);
```

```svelte
<!-- spread the form object onto <form>; field attrs via .fields -->
<script>
	import { createPost } from '../data.remote';
</script>

<form {...createPost}>
	<label>
		<h2>Title</h2>
		{#each createPost.fields.title.issues() as issue}
			<p class="issue">{issue.message}</p>
		{/each}
		<input {...createPost.fields.title.as('text')} />
	</label>

	<label>
		<h2>Write your post</h2>
		{#each createPost.fields.content.issues() as issue}
			<p class="issue">{issue.message}</p>
		{/each}
		<textarea {...createPost.fields.content.as('text')}></textarea>
	</label>

	<button>Publish!</button>
</form>
```

No `use:enhance`, no manual `fetch`, no `name` wiring — the schema **is** the contract, and types flow
from it to `fields` and to the handler argument.

## 10.2 The fields API

Each entry under `form.fields.<name>` exposes:

| Member              | Purpose                                                        |
| ------------------- | -------------------------------------------------------------- |
| `.as(type, value?)` | spread input attributes for an `<input type=…>` / `<textarea>` |
| `.value()`          | current value                                                  |
| `.set(value)`       | set the value programmatically                                 |
| `.issues()`         | validation issues for **this** field                           |

And on the form object itself:

| Member                | Purpose                                                         |
| --------------------- | --------------------------------------------------------------- |
| `.fields.allIssues()` | every issue across the form                                     |
| `.validate()`         | trigger validation imperatively                                 |
| `.preflight(schema)`  | attach a client‑side validation schema (validate before submit) |
| `.enhance(callback)`  | customize submission (§10.3)                                    |
| `.for(id)`            | create an **isolated** form instance (e.g. one row of a list)   |
| `.result`             | the ephemeral value the handler returned                        |
| `.pending`            | `true` while submitting                                         |

> 🔢 **June 2026 (2.60):** `submit` and `hidden` fields can now accept **booleans and numbers**
> directly via `.as(...)`, not just strings — so `field.as('number')` / hidden boolean flags work
> without manual string coercion. The release also added validation warnings to catch issues you
> forgot to read.

## 10.3 `enhance` and the `submit()` API — the June‑2026 model

> ⚠️ **Breaking change (2.61):** `enhance` callbacks now receive a **copy of the form remote‑function
> instance**, _not_ the old `{ form, data, submit }` object. The instance exposes a **programmatic
> `submit()`**, and `submit` returns a **boolean** indicating validity (added 2.57). This is the single
> most important API change to internalize.

```svelte
<script>
	import { createPost } from '../data.remote';
	import { showToast } from '$lib/toast';
</script>

<form
	{...createPost.enhance(async (form) => {
		try {
			if (await form.submit()) {
				form.element.reset();
				showToast('Successfully published!');
			} else {
				showToast('Invalid data!');
			}
		} catch (error) {
			showToast('Oh no! Something went wrong');
		}
	})}
>
	<!-- fields … -->
</form>
```

Read this carefully — it's the canonical post‑June‑2026 shape:

- the callback receives **`form`** (the instance), giving you `form.element`, `form.fields`, etc.;
- **`await form.submit()`** performs the submission and resolves to `true` (valid/succeeded) or `false`
  (validation failed) — branch on it;
- a thrown error means an unexpected/server failure — `catch` it.

> 🧠 **Why the change:** the old positional `{ form, data, submit }` object was awkward to type and
> couldn't be reused. Handing you the actual instance means one consistent object everywhere — in
> markup (`createPost.fields…`) and in callbacks (`form.fields…`) — with a real programmatic API.

## 10.4 Single‑flight mutations from a form

Refresh/replace queries on the **server**, in the same round‑trip (recap of §9.7):

```ts
export const createPost = form(/* schema */, async (data) => {
	const slug = await db.insertPost(data);
	getPosts().refresh();       // server-driven refresh, shipped back with the response
	redirect(303, `/blog/${slug}`);
});
```

…or choose the updates on the **client** when you submit programmatically:

```js
await createPost.submit().updates(
	getPosts(),
	getPosts({ filter: 'recent' }),
	getPosts({ filter: 'mine' }).withOverride((posts) => [newPost, ...posts])
);
```

## 10.5 Programmatic validation failures — `invalid`

When server‑side business logic fails in a way that maps to a field (not an HTTP error), raise a typed
field issue with `invalid` so it surfaces next to the input:

```ts
import { invalid } from '@sveltejs/kit';

export const buyHotcakes = form(
	v.object({ qty: v.pipe(v.number(), v.minValue(1)) }),
	async (data, issue) => {
		try {
			await db.buy(data.qty);
		} catch (e) {
			if (e.code === 'OUT_OF_STOCK') {
				invalid(issue.qty(`we don't have enough hotcakes`)); // attaches to the qty field
			}
		}
	}
);
```

The handler's **second argument** (`issue`) builds field‑targeted issues; `invalid(...)` throws them
back to the form, where `fields.qty.issues()` renders them.

## 10.6 `command` — mutations without a form

`command` is `form`'s sibling for mutations triggered by anything that isn't a form submit — button
clicks, drag‑and‑drop, keyboard shortcuts:

```ts
import * as v from 'valibot';
import { command, query, getRequestEvent } from '$app/server';
import { error } from '@sveltejs/kit';
import * as db from '$lib/server/database';

export const getLikes = query(v.string(), async (id) => {
	const [row] = await db.sql`SELECT likes FROM item WHERE id = ${id}`;
	return row.likes;
});

export const addLike = command(v.string(), async (id) => {
	const { locals } = getRequestEvent();
	if (!locals.user) error(401, 'Sign in to like');
	await db.sql`UPDATE item SET likes = likes + 1 WHERE id = ${id}`;
	getLikes(id).refresh(); // single-flight: return the new count in the same request
});
```

```svelte
<script>
	import { getLikes, addLike } from './likes.remote';
	import { showToast } from '$lib/toast';
	let { item } = $props();
</script>

<button
	onclick={async () => {
		try {
			await addLike(item.id);
		} catch (e) {
			showToast('Something went wrong!');
		}
	}}>add like</button
>

<p>likes: {await getLikes(item.id)}</p>
```

> ⚠️ **Footgun:** **commands cannot be called during render** — they're mutations, so call them from
> event handlers/effects, never directly in markup or top‑level script. (Queries _can_ be awaited in
> render; commands cannot.)

## 10.7 Choosing `form` vs `command`

- Use **`form`** whenever a `<form>` makes semantic sense: it's accessible, works without JS, and gets
  progressive enhancement for free. This should be your default for mutations with user input.
- Use **`command`** for mutations that aren't form‑shaped (a like button, reordering a list, toggling a
  setting) — and still get validation, types, and single‑flight updates.

## Exercises

1. Build `createPost` as a remote `form` with Valibot validation; render `fields.title.issues()` and
   `fields.content.issues()`. Submit with JS disabled — confirm it still works.
2. Add `.enhance(async (form) => …)` using `await form.submit()` → boolean to toast success/invalid, and
   `catch` for server errors. Reset the form on success via `form.element.reset()`.
3. Add `invalid(issue.title('Title already exists'))` on a unique‑constraint violation and render it.
4. Implement a `like` button with `command` + single‑flight `getLikes(id).refresh()`. Then try calling
   the command in markup and explain the error.

## Mastery check

- Walk through the **June‑2026 `enhance` callback** signature. What does the callback receive now, what
  does `await form.submit()` return, and how do you distinguish "invalid" from "errored"?
- What do `.as()`, `.issues()`, `.allIssues()`, `.preflight()`, and `.for(id)` each do?
- How do you attach a server‑side business error to a specific field?
- Why can queries be awaited during render but commands cannot?
- Give the decision rule for `form` vs `command`.

Next: **[Module 11 — Remote Functions IV: Prerender, Security & the June‑2026 Migration →](./11-remote-functions-part4-prerender-security-migration.md)**
</content>
