# Module 06 — SvelteKit Foundations

> **Level: L4.** Goal: own the request lifecycle — routing, loading, layouts, rendering strategies, and
> the `$app/*` surface. Reference: [Routing](https://svelte.dev/docs/kit/routing),
> [Loading data](https://svelte.dev/docs/kit/load), [Page options](https://svelte.dev/docs/kit/page-options).

SvelteKit is the application framework around the Svelte compiler: a filesystem router, a data‑loading
contract, SSR/SSG/CSR rendering, hooks, and adapters. Remote functions (Modules 08–11) are its newest
data layer — but you must understand the classic model first, because they interoperate.

## 6.1 The filesystem router

Files in `src/routes` define URLs. Special files:

| File                        | Runs on       | Purpose                                                     |
| --------------------------- | ------------- | ----------------------------------------------------------- |
| `+page.svelte`              | client+server | The page UI.                                                |
| `+page.ts`                  | client+server | **Universal** `load` — runs in both places.                 |
| `+page.server.ts`           | server only   | **Server** `load` + form actions. Can touch the DB/secrets. |
| `+layout.svelte`            | client+server | Wraps child pages; persists across navigations.             |
| `+layout.ts` / `.server.ts` | …             | Layout‑level loads (shared by children).                    |
| `+server.ts`                | server only   | API endpoints (`GET`/`POST`/…) returning `Response`.        |
| `+error.svelte`             | client+server | Error UI for the nearest boundary.                          |

Dynamic segments: `[slug]`, rest `[...path]`, optional `[[lang]]`, and matchers `[id=integer]`. This
repo uses `routes/rooms/[slug]/+page.ts` etc.

> ✅ **Do** generate links with `resolve()` from `$app/paths` (type‑safe, base‑path aware) — exactly how
> this repo's `SiteHeader`/`SiteFooter` build every internal link. External URLs bypass it intentionally.

## 6.2 `load` — universal vs server

A `load` function returns data that the page/layout receives via `data` (or, since 2.12, the `page`
state). The split:

- **Universal `+page.ts`** runs on server during SSR _and_ on the client during navigation. Use for
  data that can be fetched from anywhere (public APIs), or to return non‑serializable values
  (components, class instances).
- **Server `+page.server.ts`** runs only on the server. Use for DB queries, secrets, private env, or
  reading cookies. Returned data **must be serializable** (SvelteKit uses `devalue`, so `Date`/`Map`/
  `Set`/`BigInt` are fine — functions and class instances are not).

```ts
// src/routes/rooms/[slug]/+page.ts
import type { PageLoad } from './$types';
import { error } from '@sveltejs/kit';

export const load: PageLoad = ({ params }) => {
	const room = findRoom(params.slug);
	if (!room) error(404, 'Room not found');
	return { room, seo: { title: room.name } };
};
```

```svelte
<!-- +page.svelte -->
<script lang="ts">
	let { data } = $props(); // typed as PageData
</script>

<h1>{data.room.name}</h1>
```

Key behaviors every L4 must know:

- **Use the provided `fetch`.** `load({ fetch })` gives an instrumented fetch: it forwards cookies,
  inlines responses into the SSR payload (no double‑fetch on hydration), and resolves relative URLs.
- **Dependency tracking & invalidation.** `load` re‑runs when its `params`/`url`/`parent` deps change.
  Force re‑runs with `invalidate(url)` / `invalidate('app:custom')` (declared via `depends()`) or
  `invalidateAll()`.
- **`parent()`** merges parent layout data; **streaming** — returning a promise (not awaited) streams it
  to the client after the shell.

## 6.3 Page options

Exported from `+page`/`+layout` files to control rendering:

```ts
export const prerender = true; // build to static HTML (great for marketing pages)
export const ssr = true; //   render on the server (default)
export const csr = true; //   hydrate on the client (default)
export const trailingSlash = 'never';
```

| Strategy | `prerender` | `ssr` | `csr` | Use for                                   |
| -------- | ----------- | ----- | ----- | ----------------------------------------- |
| **SSG**  | `true`      | —     | —     | Marketing, blogs, docs (this repo's site) |
| **SSR**  | `false`     | true  | true  | Dynamic, SEO‑sensitive, per‑request data  |
| **SPA**  | `false`     | false | true  | App shells behind auth                    |

> 🧠 **Why prerender the marketing site:** zero server cost, instant TTFB from CDN, perfect SEO. Reserve
> SSR for pages whose HTML genuinely differs per request.

## 6.4 The `$app/*` toolbox

| Module             | Gives you                                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `$app/state`       | `page` (url, params, data, status, error, form), `navigating`, `updated`. **Runes‑based; prefer over the legacy `$app/stores`.**       |
| `$app/navigation`  | `goto`, `invalidate`, `invalidateAll`, `preloadData`, `beforeNavigate`, `afterNavigate`, `pushState`/`replaceState` (shallow routing). |
| `$app/paths`       | `resolve()` (type‑safe links), `asset()`, `base`, `assets`.                                                                            |
| `$app/forms`       | `enhance`, `applyAction` for classic form actions (Module 07).                                                                         |
| `$app/server`      | `query`, `form`, `command`, `prerender`, `getRequestEvent`, `read` — **remote functions** (Modules 08–11).                             |
| `$app/environment` | `browser`, `dev`, `building`, `version`.                                                                                               |

This repo's `Seo.svelte` reads `page.url` from `$app/state`; `+error.svelte` reads `page.status`/
`page.error`. That's the modern, runes‑native API.

## 6.5 Hooks, env, server‑only modules

- **`hooks.server.ts`** — `handle({ event, resolve })` wraps every request: auth, set `event.locals`,
  i18n, headers, logging. `handleFetch`, `handleError`, `handleValidationError` round it out.
- **Environment variables** — `$env/static/private`, `$env/dynamic/private` (server secrets, never
  bundled to client), and the `PUBLIC_`‑prefixed `$env/static/public` / `$env/dynamic/public`.
- **`$lib/server/`** — anything imported from here is statically prevented from reaching the client. Put
  DB clients and secret logic here. Remote functions live in `.remote.ts` and enforce the same boundary.

```ts
// src/hooks.server.ts
import type { Handle } from '@sveltejs/kit';
export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = await getUserFromCookie(event.cookies);
	return resolve(event);
};
```

`event.locals` is the **per‑request** store (contrast Module 04's module‑scope footgun) and is reachable
from server `load`, actions, endpoints, and remote functions via `getRequestEvent()`.

## Exercises

1. Add a dynamic route `blog/[slug]` with a server `load` that 404s on unknown slugs. Type `data` via
   `PageData`. Confirm `pnpm check` is green.
2. Convert a page to `prerender = true`; build and confirm static HTML output. Then make it SSR and
   explain when each is correct.
3. Set `event.locals.user` in `hooks.server.ts` and read it in a server `load`. Type it in `app.d.ts`.
4. Trigger a `load` re‑run with `invalidate` using a custom `depends('app:room')` key.

## Mastery check

- Universal vs server `load`: what runs where, and what may each return?
- Why must you use the `fetch` passed into `load` instead of global `fetch`?
- Which page‑option combination gives SSG, SSR, SPA? When is each right?
- Why is `event.locals` the correct home for per‑request state and module scope is not?
- Why prefer `$app/state` over `$app/stores` in new code?

Next: **[Module 07 — Forms & Actions →](./07-forms-and-actions.md)**
</content>
