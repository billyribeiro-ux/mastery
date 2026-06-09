# Svelte 5 & SvelteKit — The Mastery Course

> From first principles to **distinguished-engineer fluency** in Svelte 5, SvelteKit, and the
> full June‑2026 toolchain that powers this repository.

This is not a tour. It is a **graded ascent**. Each module ends with you able to do something you
could not do before, and the course as a whole is engineered so that by the final capstone you can
design, build, secure, test, and operate a production SvelteKit application at the level expected of
a principal/distinguished engineer — including the **remote functions** surface area introduced and
hardened across 2025–2026 and finalized in the [_What's new in Svelte: June 2026_](https://svelte.dev/blog/whats-new-in-svelte-june-2026)
release notes.

Everything here is grounded in the official Svelte/SvelteKit documentation (retrieved via the
Svelte MCP server) and validated against the exact dependency versions pinned in this repo.

## Who this is for

You can write a `for` loop and have shipped _something_ to the web. That's the only prerequisite.
The course takes you the rest of the way. If you already know Svelte 4, read the
[Svelte 5 migration guide](https://svelte.dev/docs/svelte/v5-migration-guide) alongside Module 02.

## The mastery ladder

Each module is tagged with the level it takes you _to_. Do not skip — later levels assume the
muscle memory built earlier.

| Level | Name             | You can…                                                                       |
| ----- | ---------------- | ------------------------------------------------------------------------------ |
| L1    | Literate         | Read any Svelte 5 component and predict what it renders.                       |
| L2    | Productive       | Build interactive components with runes, snippets, and effects — correctly.    |
| L3    | Fluent           | Model shared reactive state and async UI without footguns.                     |
| L4    | Full‑stack       | Route, load, mutate, and validate data across the client/server boundary.      |
| L5    | Remote‑native    | Use the four remote‑function flavors as your default data layer.               |
| L6    | Production‑grade | Secure, test, observe, optimize, and deploy. Own the runtime in prod.          |
| L7    | Distinguished    | Make the architectural calls. Know _why_, know the trade‑offs, teach the rest. |

## Syllabus

| #   | Module                                                                                                                             | Level |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 00  | [Environment & Toolchain](./00-environment-and-toolchain.md)                                                                       | L1    |
| 01  | [The Reactivity Mental Model](./01-reactivity-mental-model.md)                                                                     | L1→L2 |
| 02  | [Runes, in Depth](./02-runes-deep-dive.md)                                                                                         | L2    |
| 03  | [Templating & Components](./03-templating-and-components.md)                                                                       | L2→L3 |
| 04  | [Shared Reactive State](./04-shared-reactive-state.md)                                                                             | L3    |
| 05  | [Async Svelte](./05-async-svelte.md)                                                                                               | L3→L4 |
| 06  | [SvelteKit Foundations](./06-sveltekit-foundations.md)                                                                             | L4    |
| 07  | [Forms & Actions](./07-forms-and-actions.md)                                                                                       | L4    |
| 08  | [Remote Functions I — Foundations](./08-remote-functions-part1-foundations.md)                                                     | L5    |
| 09  | [Remote Functions II — Queries, Batching & Live](./09-remote-functions-part2-queries.md)                                           | L5    |
| 10  | [Remote Functions III — Forms & Commands](./10-remote-functions-part3-forms-commands.md)                                           | L5→L6 |
| 11  | [Remote Functions IV — Prerender, Security & the June‑2026 Migration](./11-remote-functions-part4-prerender-security-migration.md) | L6    |
| 12  | [Architecture, Testing, Performance & Deploy — The Capstone](./12-architecture-testing-performance-deploy.md)                      | L6→L7 |

## How to study

1. **Read with the docs open.** Every module links the canonical reference. This course teaches the
   _model_; the docs are the _spec_.
2. **Type the code.** Do not copy‑paste. Muscle memory is the point.
3. **Do the drills.** Each module ends with **Exercises** and a **Mastery check** — a short list of
   questions a staff‑level interviewer would ask. If you can't answer them cold, re‑read.
4. **Use the Svelte MCP server.** This repo is configured with `@sveltejs/mcp` (see `.mcp.json`).
   When you write components, run them through the `svelte-autofixer` tool until it returns no
   issues — that is the same loop this course was authored with.

## Conventions

- ✅ **Do** / ❌ **Don't** boxes mark the difference between code that works and code that ships.
- 🧠 **Why** boxes explain the underlying machine — the difference between L2 and L7.
- ⚠️ **Footgun** boxes flag the mistakes that cost senior engineers an afternoon.
- 🔬 **Internals** boxes go below the API into the runtime. Skippable on first read; required for L7.

A note on stability: features marked **experimental** (async `await`, remote functions) are
opt‑in and may change outside a semver‑major release. They are taught here because they are the
present and near future of the framework — but every experimental surface is labelled, and the
flags you need are always shown.

Begin: **[Module 00 — Environment & Toolchain →](./00-environment-and-toolchain.md)**
</content>
</invoke>
