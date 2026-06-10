# Module 08 — Remote Functions I: Foundations

> **Level: L5.** Goal: understand what remote functions _are_, set them up correctly, and write your
> first `query`. This is the data layer the rest of the course builds on. Reference:
> [Remote functions](https://svelte.dev/docs/kit/remote-functions), [`$app/server`](https://svelte.dev/docs/kit/$app-server),
> and [_What's new in Svelte: June 2026_](https://svelte.dev/blog/whats-new-in-svelte-june-2026).

> ⚠️ **Experimental** (available since SvelteKit **2.27**). Opt‑in flags below. APIs evolved through
> 2.57–2.61; this course teaches the **post‑June‑2026** surface and flags every change in Module 11.

## 8.1 The idea

A remote function is a function you **call anywhere** in your app (even in markup) that **always runs on
the server**. SvelteKit generates an HTTP endpoint for it and, on the client, replaces your import with a
`fetch` wrapper that calls that endpoint. You write one function; you get type‑safe client↔server
communication with no manual API routes, no client/`fetch` boilerplate, and no codegen.

```text
   client component                         server
   ────────────────                         ──────
   import { getPosts }   ──fetch(generated endpoint)──▶   getPosts() runs here,
   from './data.remote'                                   touches the DB, returns data
        │                                                        │
        └──────────── typed result, devalue-serialized ◀─────────┘
```

Because they run on the server, remote functions can freely import from `$lib/server` and read secrets —
that code is statically guaranteed never to reach the browser.

> 🧠 **Why this is the future:** `load` is route‑coupled and runs on navigation; classic actions are
> route‑coupled and form‑shaped. Remote functions are **decoupled, composable, end‑to‑end‑typed units of
> server logic** you can call from any component — and combined with experimental `await` (Module 05),
> you can load and mutate data _directly inside your markup_.

## 8.2 Setup

Two flags — one for SvelteKit (generate the endpoints) and one for the Svelte compiler (so you can
`await` the results in components):

```js
// svelte.config.js
/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		experimental: {
			remoteFunctions: true
		}
	},
	compilerOptions: {
		experimental: {
			async: true
		}
	}
};

export default config;
```

> 🔬 **Note for this repo:** both flags are enabled in `svelte.config.js`, and the capstone at
> `src/routes/roomboard/` (with `data.remote.ts`) is a working reference for everything in Modules
> 08–11. Enabling the flags opts the whole app into the experimental async runtime (Module 05), so in
> your own projects do it deliberately.

## 8.3 The `.remote.ts` file and the four flavors

Remote functions are **exported from a `.remote.js`/`.remote.ts` file**, placed anywhere in `src`
**except** `src/lib/server`. They come in four flavors:

| Flavor          | Import        | Purpose                                                           |
| --------------- | ------------- | ----------------------------------------------------------------- |
| **`query`**     | `$app/server` | Read **dynamic** data from the server.                            |
| **`form`**      | `$app/server` | Write data via a progressively‑enhanced `<form>`.                 |
| **`command`**   | `$app/server` | Write data from code (button click, drag, etc.) — not form‑bound. |
| **`prerender`** | `$app/server` | Read **static** data computed at build time.                      |

```ts
import { query, form, command, prerender } from '$app/server';
```

This module covers `query` basics and the cross‑cutting concerns (errors, the request event). Module 09
goes deep on queries (batching, live); Module 10 on `form`/`command`; Module 11 on `prerender`, security,
and migration.

## 8.4 Your first `query`

```ts
// src/routes/blog/data.remote.ts
import { query } from '$app/server';
import * as db from '$lib/server/database';

export const getPosts = query(async () => {
	const posts = await db.sql`
		SELECT title, slug FROM post ORDER BY published_at DESC
	`;
	return posts;
});
```

Call it in a component. With experimental `async`, you can `await` it **directly in markup**:

```svelte
<script>
	import { getPosts } from './data.remote';
</script>

<ul>
	{#each await getPosts() as { title, slug }}
		<li><a href="/blog/{slug}">{title}</a></li>
	{/each}
</ul>
```

Wrap it in a `<svelte:boundary>` with a `pending` snippet (Module 05) for loading UI. The query result
is also an object with `loading`, `error`, and `current` properties for non‑`await` access, plus a
`.refresh()` method to re‑fetch.

## 8.5 Arguments must be validated

The moment a query takes an argument, it becomes a **public HTTP endpoint that accepts input from
anyone.** SvelteKit therefore requires a **Standard Schema** validator (Valibot, Zod, etc.) as the first
argument; the validated value is passed to your handler:

```ts
import * as v from 'valibot';
import { query, error } from '$app/server';

export const getPost = query(v.string(), async (slug) => {
	const [post] = await db.sql`SELECT * FROM post WHERE slug = ${slug}`;
	if (!post) error(404, 'Not found');
	return post;
});
```

```svelte
<script>
	import { getPost } from './data.remote';
	let { slug } = $props();
</script>

<h1>{(await getPost(slug)).title}</h1>
```

> ⚠️ **Footgun / security:** never skip validation on an argument "because the client only ever passes
> good values." The client is not your only caller — the endpoint is on the public internet. Validate at
> the boundary, every time. (Full security model: Module 11.)

## 8.6 Errors and redirects

Inside any remote function you can use the same helpers as `load`/actions, imported from `@sveltejs/kit`:

```ts
import { error, redirect } from '@sveltejs/kit';

export const getInvoice = query(v.string(), async (id) => {
	const invoice = await db.invoices.find(id);
	if (!invoice) error(404, 'No such invoice');
	if (invoice.archived) redirect(307, '/invoices');
	return invoice;
});
```

`error()` produces an HTTP error (caught by the nearest error boundary / `+error.svelte`); `redirect()`
navigates. Both **throw**, so code after them doesn't run.

## 8.7 The request event — `getRequestEvent`

Remote functions don't receive `event` as a parameter (you call them with your own arguments). To reach
the request context — cookies, headers, `locals` set by `hooks.server.ts` (e.g. the authenticated user) —
call **`getRequestEvent()`**:

```ts
import { query, getRequestEvent } from '$app/server';
import { error } from '@sveltejs/kit';

export const getProfile = query(async () => {
	const { locals } = getRequestEvent();
	if (!locals.user) error(401, 'Sign in required');
	return db.profiles.find(locals.user.id);
});
```

This is how remote functions do **auth**: the user is established once in `hooks.server.ts`, then every
remote function reads `locals.user` via `getRequestEvent()`. (Auth patterns: Module 11.)

> 🧠 **Mental model:** a remote function = a validated input + the ambient request event (via
> `getRequestEvent`) + server‑only capabilities (`$lib/server`). That's a complete, secure server
> handler — minus the routing and serialization you used to write by hand.

## 8.8 Serialization

Results are serialized with **devalue**, so you can return `Date`, `Map`, `Set`, `BigInt`, etc. — not
just JSON. You cannot return functions or class instances.

## Exercises

1. Create `src/routes/items/data.remote.ts` with `getItems()` (no args) and `getItem(id)` (validated
   with Valibot). Render both with `await` inside a `pending` boundary.
2. Make `getItem` `error(404)` on a missing id and confirm it renders `+error.svelte`.
3. Add `getMe()` that reads `locals.user` via `getRequestEvent()` and `error(401)` when absent. Set the
   user in `hooks.server.ts`.
4. Return a `Map` from a query and confirm it deserializes as a real `Map` on the client (devalue).

## Mastery check

- What are the two config flags for remote functions, and what does each enable?
- Where may `.remote.ts` files live, and where may they **not**? Why?
- Why is a validation schema **required** the instant a query takes an argument?
- How does a remote function obtain the authenticated user without an `event` parameter?
- What can/can't you return from a remote function, and what library handles serialization?

Next: **[Module 09 — Remote Functions II: Queries, Batching & Live →](./09-remote-functions-part2-queries.md)**
</content>
