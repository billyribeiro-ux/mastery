# Module 09 — Remote Functions II: Queries, Batching & Live

> **Level: L5.** Goal: total command of the read side — caching/dedup, `query.batch`, the
> June‑2026 `query.live`, refreshing/overriding, and awaiting queries everywhere now that `.run()` is
> gone. Reference: [Remote functions](https://svelte.dev/docs/kit/remote-functions),
> [`$app/server`](https://svelte.dev/docs/kit/$app-server), [_June 2026_](https://svelte.dev/blog/whats-new-in-svelte-june-2026).

## 9.1 The query object

Calling a query returns a **query object** — awaitable for its value, and carrying reactive state:

```svelte
<script>
	import { getPosts } from './data.remote';
	const posts = getPosts();
</script>

{#if posts.error}<p>Failed.</p>
{:else if posts.loading}<p>Loading…</p>
{:else}
	<ul>
		{#each posts.current as p (p.slug)}<li>{p.title}</li>{/each}
	</ul>
{/if}
```

| Member              | Meaning                                                         |
| ------------------- | --------------------------------------------------------------- |
| `await query()`     | resolves to the value                                           |
| `.current`          | the latest resolved value (or `undefined` before first resolve) |
| `.loading`          | `true` while a request is in flight                             |
| `.error`            | the error, if the last request failed                           |
| `.refresh()`        | re‑fetch from the server                                        |
| `.withOverride(fn)` | apply an optimistic local override (§9.6)                       |
| `.set(value)`       | set the cached value directly (used in single‑flight mutations) |

> ⚠️ **June‑2026 breaking change:** `.run()` was **removed** from remote queries. Use `await query()`
> directly — in markup, event handlers, async callbacks, and module scope alike. (Migration: Module 11.)

## 9.2 Caching, dedup, and cache keys

Within a request/tick, identical query calls are **deduplicated** — call `getPost('a')` in three
components and the server is hit once; all three share the result. The cache key is derived from the
**arguments**, and argument objects are normalized so member order doesn't matter:

```ts
getPosts({ limit: 10, offset: 10 }); // ┐ same cache key — one request
getPosts({ offset: 10, limit: 10 }); // ┘ (objects/Maps/Sets are sorted)
```

> 🧠 **Why this matters:** you can call queries wherever you need the data — no lifting to a parent, no
> prop‑drilling, no "fetch once and pass down." Co‑locate the data need with the component that has it;
> the cache makes it free. This is the biggest day‑to‑day ergonomics win of remote functions.

## 9.3 `query.batch` — coalesce N calls into one request

When many components each ask for one item (the classic N+1), `query.batch` collects all the calls made
in the same tick and hands your server **one array** of arguments; you return a lookup function:

```ts
import * as v from 'valibot';
import { query } from '$app/server';
import * as db from '$lib/server/database';

export const getWeather = query.batch(v.string(), async (cityIds) => {
	const rows = await db.sql`SELECT * FROM weather WHERE city_id = ANY(${cityIds})`;
	const lookup = new Map(rows.map((w) => [w.city_id, w]));
	// return a resolver: (input, index) => output
	return (cityId) => lookup.get(cityId);
});
```

```svelte
{#each cities as city (city.id)}
	<WeatherCard weather={await getWeather(city.id)} /> <!-- N calls → 1 request -->
{/each}
```

The handler receives the **array** of arguments and must return a function `(input, index) => output`
that maps each argument to its result. This is the idiomatic fix for per‑row fetches.

## 9.4 `query.live` — real‑time subscriptions (June 2026)

`query.live` streams data from the server using an **async generator**. The June‑2026 release made live
queries **async‑iterable** and integrated them with the async runtime:

```ts
// src/routes/clock/time.remote.ts
import { query } from '$app/server';

export const getTime = query.live(async function* () {
	while (true) {
		yield new Date();
		await new Promise((f) => setTimeout(f, 1000));
	}
});
```

```svelte
<script>
	import { getTime } from './time.remote.js';
	const time = getTime();
</script>

<p>{await time}</p>
<p>connected: {time.connected}</p>
<button onclick={() => time.reconnect()}>Reconnect</button>
```

Live query objects expose **`connected`** (a reactive boolean) and **`reconnect()`**. They're also
async‑iterable, so you can consume the stream directly:

```js
for await (const value of getTime()) {
	console.log('tick', value);
}
```

> 🧠 **When to reach for `live`:** prices, presence, notifications, progress — anything where the server
> pushes. For data that only changes in response to _your_ mutations, a normal `query` + `refresh()`
> (or single‑flight updates, §9.6 / Module 10) is simpler.

## 9.5 Refreshing

`.refresh()` re‑runs the query on the server and updates all consumers. Trigger it after a mutation, on
an interval, or on user action:

```svelte
<button onclick={() => posts.refresh()}>Reload</button>
```

For mutation‑driven refresh, prefer **single‑flight updates** (drive the refresh from the server during
the mutation) so the new data comes back in the _same_ round‑trip — covered next and in Module 10.

## 9.6 Optimistic UI: `withOverride` and `set`

Show the expected result instantly, then reconcile with the server:

- **`query(args).withOverride(fn)`** — apply a temporary client‑side transform that's discarded when
  fresh data arrives. Ideal during a mutation's in‑flight window.
- **`query(args).set(value)`** — set the cached value directly (typically called _on the server_ inside
  a mutation to push the authoritative new value back; see single‑flight below).

```js
// client: optimistic add while the command runs
await addPost({ title }).updates(
	getPosts().withOverride((posts) => [{ title, slug: 'pending' }, ...posts])
);
```

## 9.7 Single‑flight mutations (the server side)

A mutation (`form`/`command`, Module 10) can refresh or set queries **on the server**, returning the
updated data in the same response — no extra round‑trip:

```ts
export const createPost = form(/* schema */, async (data) => {
	const slug = await db.insertPost(data);
	getPosts().refresh();        // re-run on the server, ship the result back
	getPost(slug).set(newPost);  // or set a specific instance directly
	redirect(303, `/blog/${slug}`);
});
```

On the client you can target which queries to update:

```js
await form.submit().updates(
	getPosts(),
	getPosts({ filter: 'recent' }),
	getPosts({ filter: 'mine' }).withOverride((posts) => [newPost, ...posts])
);
```

> 🔬 **Internals:** "single‑flight" means the mutation **and** the resulting query refresh travel in one
> HTTP exchange. Compare the naive approach (mutate → await → separately refresh → await) which is two
> round‑trips and a flash of stale UI. Single‑flight is why remote mutations feel instant.

## Exercises

1. Implement `getItem(id)` and render it in 5 sibling cards on one page. Open the network tab and prove
   only one request fires (dedup). Then pass `{a:1,b:2}` and `{b:2,a:1}` and confirm one key.
2. Convert a per‑row `getWeather(id)` into `query.batch`; verify N renders → 1 request.
3. Build a live clock with `query.live`; show `connected` and a `reconnect()` button. Then consume it
   with `for await`.
4. Add an optimistic `withOverride` to a list while a command runs; make the command fail and confirm
   the override is discarded.

## Mastery check

- What is a query's cache key, and why does `{a,b}` vs `{b,a}` resolve to one request?
- When do you choose `query.batch` over plain `query`, and what must its handler return?
- What does `query.live` give you that `query` + interval `refresh` does not? What's `connected`?
- Define single‑flight mutation and explain why it beats mutate‑then‑refresh.
- `.run()` is gone — what replaces it, and in which contexts can you now await a query?

Next: **[Module 10 — Remote Functions III: Forms & Commands →](./10-remote-functions-part3-forms-commands.md)**
</content>
