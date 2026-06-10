# Module 12 — Architecture, Testing, Performance & Deploy — The Capstone

> **Level: L6 → L7.** Goal: the judgment that makes a distinguished engineer — choosing the right data
> strategy, testing the right things, finding real performance wins, and operating in production. This
> module ties every prior module into a coherent system.

## 12.1 The data‑layer decision matrix

You now have four ways to move data across the boundary. The L7 skill is choosing correctly, reflexively.

| Need                                                      | Use                                   |
| --------------------------------------------------------- | ------------------------------------- |
| Data the page needs to render, route‑coupled, on nav      | **`load`** (server or universal)      |
| Static data fixed at deploy                               | **`prerender`** remote function       |
| Dynamic read, co‑located with the component that needs it | **`query`** remote function           |
| N per‑row reads                                           | **`query.batch`**                     |
| Server‑pushed / real‑time                                 | **`query.live`**                      |
| Mutation from a `<form>` (with no‑JS fallback)            | **`form`** remote (or classic action) |
| Mutation from code (button, drag, shortcut)               | **`command`** remote                  |

> 🧠 **The synthesis:** `load` is for _page composition_; remote functions are for _everything else_.
> Marketing/docs pages prerender. App pages compose with `load` for the shell and `query` for
> co‑located data. Mutations are `form`/`command` with single‑flight refresh. Internalize this and you
> stop re‑litigating it per feature.

## 12.2 Testing strategy

This repo runs **two Vitest projects** plus Playwright (see `vite.config.ts`):

- **client project** — real‑browser component tests (`*.svelte.{test,spec}.ts`) via
  `@vitest/browser-playwright` + `vitest-browser-svelte`. Render components, interact, assert DOM.
- **server project** — Node environment for pure logic (`*.{test,spec}.ts`), excluding `.svelte` tests.
- **Playwright e2e** — `*.e2e.ts` against a built `preview` server (real navigation, real network).

```ts
// Button.svelte.test.ts — browser/component test (illustrative)
import { render } from 'vitest-browser-svelte';
import { expect, test } from 'vitest';
import Button from './Button.svelte';

test('renders label and handles click', async () => {
	let clicked = 0;
	const screen = render(Button, { props: { onclick: () => clicked++, children: () => 'Go' } });
	const btn = screen.getByRole('button', { name: 'Go' });
	await btn.click();
	expect(clicked).toBe(1);
});
```

> 🧠 **What to test at each layer (the pyramid for SvelteKit):**
>
> - **Server unit** — remote functions' logic, validation, authz branches (mock the DB; assert that an
>   unauthorized caller gets 403). Pure functions, fast, many.
> - **Component (browser)** — accessibility roles, rendered output, interaction. Some.
> - **E2E (Playwright)** — critical user journeys end‑to‑end (login, checkout). Few, high‑value.
>
> Test **remote functions like the public endpoints they are**: assert that bad input is rejected and
> that authz is enforced — those tests are security regression tests.

The repo enables `expect: { requireAssertions: true }` — a test that asserts nothing fails. Good.

## 12.3 Performance

Svelte's compiler gives you fine‑grained updates for free, so app‑level perf is mostly about **data and
bytes**, not re‑renders:

- **Render strategy first.** Prerender anything static (the cheapest request is one your server never
  sees). Stream slow data from `load` instead of blocking the shell.
- **Kill waterfalls.** Heed the `await_waterfall` warning (Module 05). Fetch independent data
  concurrently; use `query.batch` for N+1s; use single‑flight mutations to avoid mutate‑then‑refetch
  round‑trips.
- **Right‑size reactivity.** `$state.raw` for big immutable data; `$derived` over `$effect`; key your
  `{#each}` so the DOM diff is minimal.
- **Ship less JS.** `prerender`/`ssr` reduce client work; lazy‑load heavy components with dynamic
  `import()`; keep `$lib/server` out of the client (it's enforced, but watch what you import where).
- **Preload on intent.** `data-sveltekit-preload-data` on links, or `fork()` (Module 05) for speculative
  async on hover/focus.
- **Measure.** Vite 8/Rolldown prints plugin timings; use the bundle visualizer and real Lighthouse/Web
  Vitals, not vibes.

## 12.4 Observability & errors in production

- **`hooks.server.ts → handleError`** is your server error funnel: log with context, return a safe,
  redacted message to the client. Never leak `stack`/`message` (Module 05's `transformError` note).
- **`handleValidationError`** customizes the response when remote‑function input fails schema validation.
- **Tracing/observability** — SvelteKit's observability hooks let you trace slow requests and find
  bottlenecks; wire them to your APM.
- **Client errors** — `hooks.client.ts → handleError` plus `<svelte:boundary onerror>` for render/effect
  failures.

## 12.5 Deployment (this repo: Vercel)

`@sveltejs/adapter-vercel` turns the build into Vercel functions. Principal‑level levers:

- **Per‑route runtime/region** — choose Node vs Edge per route; pin regions near your data.
- **ISR (Incremental Static Regeneration)** — cache + revalidate for "mostly static" pages, bridging
  `prerender` and SSR.
- **Image optimization & env** — configure via the adapter; keep private env in `$env/*/private`.
- **Prerender what you can** — the marketing site here is a prime SSG candidate: deploy as static, pay
  nothing per request, serve from CDN.

> ✅ **Do** make the deploy reproducible: pinned Node (`engines` + `.nvmrc`), pinned `packageManager`,
> `pnpm install --frozen-lockfile` in CI, `pnpm check && pnpm lint && pnpm test` as the gate.

## 12.6 The capstone project

Build **"RoomBoard"** — a live trading‑room dashboard — exercising the whole course. A working
reference implementation ships in this repo at `src/routes/roomboard/` (`data.remote.ts` for all the
remote functions, `+page.svelte` for the async UI, `src/lib/server/roomboard/` for the data layer with
unit tests, `src/hooks.server.ts` for the demo auth). Build your own before reading it:

1. **Shell**: prerendered marketing landing (`prerender = true`) + an authed app section (SSR).
2. **Auth**: `hooks.server.ts` sets `locals.user`; remote functions enforce authn/authz.
3. **Reads**: `query` for the room list (co‑located, dedup‑shared); `query.batch` for per‑room stats;
   `query.live` for a live price/heartbeat ticker with `connected`/`reconnect()`.
4. **Writes**: a remote `form` to create a room (Valibot schema, field issues, `enhance` with
   `await form.submit()` boolean handling); a `command` to "join"/"leave" with single‑flight refresh and
   `withOverride` optimism.
5. **Async UI**: `<svelte:boundary>` with `pending` for first load, `$effect.pending()` for revalidation,
   `failed`+`onerror` for resilience.
6. **State**: a context‑provided reactive class for client UI state (filters, selection via `SvelteSet`);
   no module‑scope server state.
7. **Quality**: server unit tests for every remote function (validation + authz), browser tests for the
   form and ticker, one Playwright journey (sign in → create room → join). `pnpm check && lint && test`
   green.
8. **Ship**: deploy to Vercel; prerender the landing, SSR the app, pick runtimes/regions; wire
   `handleError` to your logger with redaction.

If you can build RoomBoard and defend every decision in §12.1 — and pass the security checklist in
Module 11 — you are operating at the level this course set out to deliver.

## Mastery check (the L7 viva)

- Given a new feature, walk the §12.1 matrix aloud and justify your data choice against the alternatives.
- Where do remote functions sit in the test pyramid, and what are the _security_ regression tests you
  owe for each one?
- Name three performance wins that are about data/bytes rather than re‑renders, and why Svelte makes
  re‑render tuning mostly unnecessary.
- How do you prevent a production error from leaking sensitive data, on both server and client?
- Defend a deployment topology (prerender/SSR/edge/regions) for RoomBoard to a skeptical staff engineer.

---

## You've reached the top

You can now read any Svelte 5 codebase, reason about its reactivity from first principles, model state
without footguns, drive the full client/server boundary with `load` and the four remote‑function
flavors (current as of June 2026), secure and test them like the public endpoints they are, and ship and
operate the result. That's mastery.

Keep the loop alive: when the framework moves, consult the docs via the **Svelte MCP server** and run
your components through the **autofixer** until clean. The spec is the source of truth; this course was
the map. **← [Back to the syllabus](./README.md)**
</content>
