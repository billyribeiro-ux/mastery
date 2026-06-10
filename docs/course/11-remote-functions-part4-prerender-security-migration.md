# Module 11 — Remote Functions IV: Prerender, Security & the June‑2026 Migration

> **Level: L6.** Goal: the `prerender` flavor, the security model that makes remote functions safe in
> production, and a precise migration guide for every breaking change landed across 2.57–2.61 and
> summarized in [_What's new in Svelte: June 2026_](https://svelte.dev/blog/whats-new-in-svelte-june-2026).

## 11.1 `prerender` — static data at build time

`prerender` looks like `query` but runs at **build time**; its result is baked into the deployment and
served from the platform cache/CDN. Use it for data that changes only on deploy — config, CMS content,
docs:

```ts
import * as v from 'valibot';
import { prerender } from '$app/server';
import * as db from '$lib/server/database';

// no-argument: computed once at build
export const getNavTree = prerender(async () => {
	return buildNavFromCms();
});

// with arguments + validation: prerender a known set
export const getDoc = prerender(
	v.string(),
	async (slug) => {
		const doc = await db.docs.find(slug);
		if (!doc) error(404, 'No such doc');
		return doc;
	},
	{
		inputs: () => ['intro', 'install', 'api'] // which arg values to prerender
	}
);
```

> 🧠 **`prerender` vs `query`:** identical call‑site ergonomics, opposite freshness model. `prerender` =
> zero runtime cost, possibly stale until next deploy. `query` = always fresh, costs a server hit. Pick
> by how often the data changes relative to deploys.

## 11.2 The security model — every remote function is a public endpoint

This is the section that separates engineers who _use_ remote functions from those who can be **trusted**
with them.

When you write a remote function, SvelteKit generates a publicly reachable HTTP endpoint. Anyone can
call it with any payload. Therefore:

1. **Validate every argument** with a Standard Schema. The schema is your input firewall. A query/
   command/form _without_ a schema must take no arguments; the moment it takes input, validate it.
2. **Authenticate and authorize inside the function.** Read `locals.user` via `getRequestEvent()` and
   check permissions for _this specific operation_ on _this specific resource_. Don't assume the UI hid
   the button — the endpoint doesn't know about your UI.
3. **Keep secrets server‑side.** Remote functions run on the server and may import `$lib/server` and
   `$env/*/private`. That code never ships to the client — but don't _return_ secrets in the payload.
4. **Return only what the caller may see.** Shape the response; never spread a whole DB row that
   contains password hashes, internal flags, or other users' data.
5. **Treat mutations as state‑changing and rate‑limit them.** A `command`/`form` that's expensive or
   abusable needs throttling/quotas just like any API.

```ts
import { query, getRequestEvent } from '$app/server';
import { error } from '@sveltejs/kit';
import * as v from 'valibot';

export const getInvoice = query(v.string(), async (id) => {
	const { locals } = getRequestEvent();
	if (!locals.user) error(401);

	const invoice = await db.invoices.find(id);
	if (!invoice) error(404);
	if (invoice.ownerId !== locals.user.id) error(403); // authorization, per-resource

	// project only safe fields
	return { id: invoice.id, total: invoice.total, status: invoice.status };
});
```

> ⚠️ **Footgun (the classic breach):** an authenticated endpoint that checks "is the user logged in?"
> but not "does this user own resource X?" — the **IDOR** vulnerability. `error(401)` is authentication;
> `error(403)` on ownership mismatch is authorization. You need both.

### Validation libraries

Any **Standard Schema** library works — **Valibot** (tiny, tree‑shakeable; used throughout this course)
or **Zod** (ubiquitous). Validate inputs at the boundary; consider validating/projecting outputs too
when shape correctness matters.

## 11.3 The June‑2026 migration guide

If you adopted remote functions during the 2.27–2.56 preview, here is everything that changed, with the
version it landed in. Read the [SvelteKit CHANGELOG](https://github.com/sveltejs/kit) for the authoritative
list; this is the working summary.

| Version  | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | What to do                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **2.57** | `submit` now **returns a boolean** indicating validity for enhanced remote forms.                                                                                                                                                                                                                                                                                                                                                                                               | In `enhance` callbacks, branch on `await form.submit()`.                                                                 |
| **2.58** | **Breaking:** `requested(...)` now **requires `limit`** and yields `{ arg, query }` entries instead of returning the validated argument directly.                                                                                                                                                                                                                                                                                                                               | Update any request‑time inspection code to pass `limit` and destructure `{ arg, query }`.                                |
| **2.59** | `requested(...)` now supports **`query.batch(...)`**; **`query.live(...)`** introduced (experimental).                                                                                                                                                                                                                                                                                                                                                                          | You can inspect batch queries at request time; start adopting `live` for streams.                                        |
| **2.60** | `submit` and `hidden` remote‑form fields can accept **booleans and numbers** directly; added **validation warnings** for unread issues.                                                                                                                                                                                                                                                                                                                                         | Drop manual string coercion for numeric/boolean fields; read your issues to clear warnings.                              |
| **2.61** | **Breaking:** `.run()` **removed** from remote queries — use `await query()` everywhere. **Breaking:** `enhance` callbacks now receive a **copy of the form instance** (not `{ form, data, submit }`) and expose a programmatic **`submit()`**. Queries can now be **awaited in event handlers, async callbacks, and module scope**, with cache dedup shared across reactive and non‑reactive consumers. `query.live(...)` is now **async‑iterable** and integrated with async. | Replace all `.run()` with `await query()`. Rewrite `enhance` callbacks to `async (form) => { … await form.submit() … }`. |

### Mechanical before/after

```js
// ❌ before (≤ 2.60)
const data = await getPosts.run();

// ✅ after (2.61+)
const data = await getPosts();
```

```svelte
<!-- ❌ before: positional { form, data, submit } -->
<form use:enhance={({ form, data, submit }) => { /* … */ }}>

<!-- ✅ after (2.61+): the instance, with await submit() → boolean -->
<form {...createPost.enhance(async (form) => {
	if (await form.submit()) showToast('done'); else showToast('invalid');
})}>
```

> 🧠 **Why these landed together:** the through‑line of June 2026 is _convergence on the async runtime_.
> Removing `.run()` makes queries plain awaitables usable anywhere; handing `enhance` the real instance
> unifies the form API; `query.live` becoming async‑iterable folds streams into the same `await`/`for
await` model as everything else. Internalize the async model (Module 05) and the rest is consistent.

## 11.4 Production checklist for a remote function

Before you ship any `.remote.ts` export, verify:

- [ ] Arguments validated with a Standard Schema (or the function takes none).
- [ ] `getRequestEvent()` used for auth; both **401** (authn) and **403** (authz, per‑resource) handled.
- [ ] Response projected to safe fields only — no secrets, no other users' data.
- [ ] Mutations rate‑limited/quota‑checked where abuse is possible.
- [ ] Single‑flight `refresh()`/`set()`/`updates()` wired so the UI reflects the mutation in one trip.
- [ ] `error()`/`redirect()` used for control flow; `invalid(issue.x(...))` for field‑level failures.
- [ ] Errors don't leak `message`/`stack` to clients (handled via `handleError`).
- [ ] Live queries clean up generators; clients handle `connected`/`reconnect()`.

## Exercises

1. Add `prerender` for a docs page set via `inputs`, and a runtime `query` for a live counter on the
   same page. Articulate why each flavor fits.
2. Write `getInvoice(id)` with full authn **and** per‑resource authz; prove an IDOR attempt gets `403`,
   not the data.
3. Take a function written against the 2.55 API (`.run()`, positional `enhance`) and migrate it to
   2.61+. List each line you changed and the version that necessitated it.

## Mastery check

- Why is "every remote function is a public endpoint" the single most important security fact, and what
  five defenses follow from it?
- Distinguish 401 vs 403 and describe the IDOR bug that conflating them creates.
- Recite the 2.61 breaking changes and the exact migration for each.
- `prerender` vs `query`: give the decision rule in one sentence.
- What is the unifying theme behind the June‑2026 remote‑function changes?

Next: **[Module 12 — Architecture, Testing, Performance & Deploy →](./12-architecture-testing-performance-deploy.md)**
</content>
