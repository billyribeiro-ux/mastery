# Module 00 — Environment & Toolchain

> **Level: L1.** Goal: a reproducible, fast, type‑safe dev loop, and an understanding of every tool
> in this repository's stack and _why_ it's there.

A distinguished engineer is never confused about their own build. Before a single rune, you own the
machine.

## 0.1 The stack, annotated

This repository (`mastery`) is the reference application for the course. Its `package.json` pins the
exact toolchain you'll master:

| Tool                                        | Role                                                                |
| ------------------------------------------- | ------------------------------------------------------------------- |
| **Svelte 5**                                | The compiler + runtime. Runes, snippets, async.                     |
| **SvelteKit 2** (`@sveltejs/kit`)           | The app framework: routing, loading, SSR, remote functions.         |
| **Vite 8**                                  | Dev server + build. Vite 8 builds on **Rolldown** (Rust bundler).   |
| **`@sveltejs/adapter-vercel`**              | Turns the build into Vercel serverless/edge functions.              |
| **TypeScript 6** (strict)                   | Types everywhere, including `.svelte` files via `svelte-check`.     |
| **Vitest 4** + `@vitest/browser-playwright` | Unit + real‑browser component tests.                                |
| **Playwright**                              | End‑to‑end tests against a built preview.                           |
| **ESLint 10** (flat config) + **Prettier**  | Correctness + formatting.                                           |
| **pnpm 11**                                 | Package manager. Content‑addressed store, strict by default.        |
| **`@sveltejs/mcp`**                         | The Svelte MCP server — live docs + an autofixer for your AI tools. |

> 🧠 **Why pnpm here?** `pnpm` uses a content‑addressed global store and symlinks, so installs are
> fast and disk‑cheap, and its **strict** `node_modules` prevents you from importing packages you
> never declared. This repo also pins Node via `engines` + `.nvmrc` so every contributor — and CI —
> runs the same runtime.

### Node version is pinned, on purpose

```jsonc
// package.json
"engines": { "node": "24.16.0" },
"packageManager": "pnpm@11.5.2"
```

`.nvmrc` carries the same version. With `engine-strict=true` in `.npmrc`, an install on the wrong
Node **fails loudly** instead of producing a subtly different lockfile. This is L1 hygiene that
prevents L6 incidents.

> ⚠️ **Footgun:** `@types/node` must track your _runtime_ major (here, `24.x`), not "latest". If you
> let it drift to a newer major than your Node, you'll get type definitions for APIs that don't exist
> at runtime.

### pnpm 11 build approval

Native dependencies (like `esbuild`) ship install scripts. pnpm 11 will **not** run them unless you
approve, recorded in `pnpm-workspace.yaml`:

```yaml
allowBuilds:
  esbuild: true
```

> 🔬 **Internals:** Blocking arbitrary post‑install scripts is a supply‑chain defense. An attacker who
> publishes a malicious version of a transitive dep can't execute code on your machine on `install`
> unless that package is on your `allowBuilds` allowlist.

## 0.2 The scripts you'll live in

```sh
pnpm dev          # Vite dev server with HMR
pnpm build        # production build (adapter-vercel output)
pnpm preview      # serve the production build locally
pnpm check        # svelte-kit sync && svelte-check  → type-checks .svelte too
pnpm lint         # prettier --check . && eslint .
pnpm format       # prettier --write .
pnpm test:unit    # vitest (client + server projects)
pnpm test:e2e     # playwright
pnpm test         # unit (run mode) + e2e
```

**`svelte-kit sync`** is the unsung hero: it generates `.svelte-kit/types` (the `./$types` imports)
and `tsconfig` glue. Anytime types for routes look wrong, run `pnpm check` — it syncs first.

> ✅ **Do** wire `pnpm check` and `pnpm lint` into CI and a pre‑push hook. Type errors in `.svelte`
> files are invisible to `tsc` alone — only `svelte-check` sees them.

## 0.3 Project structure (SvelteKit conventions)

```text
src/
  app.html          Document shell (%sveltekit.head%, %sveltekit.body%)
  app.css           Global styles
  app.d.ts          Ambient types: App.Locals, App.PageData, App.Error, App.Platform
  hooks.server.ts   Server request lifecycle (auth, i18n, logging)
  hooks.client.ts   Client-side error handling
  lib/              Your code. Imported as `$lib/...`
    server/         Server-ONLY. Importing this client-side is a build error.
  routes/           The filesystem router. +page, +layout, +server, +error.
  *.remote.ts       Remote functions — callable anywhere, run on the server.
static/             Served verbatim at the root.
```

Two rules that prevent whole classes of bugs:

- **`$lib/server/`** and **`.remote.ts`** files are server‑only. SvelteKit _statically guarantees_
  their code (and your secrets) never reach the browser bundle.
- The router is the filesystem. There is no route config object to drift out of sync.

## 0.4 Editor + AI loop (the MCP server)

`.mcp.json` registers the official Svelte MCP server:

```jsonc
{
	"mcpServers": {
		"svelte": { "type": "stdio", "command": "npx", "args": ["-y", "@sveltejs/mcp"] }
	}
}
```

It exposes three tools your AI assistant should use on every Svelte task:

1. **`list-sections`** — the documentation map.
2. **`get-documentation`** — fetch the canonical text for a topic (don't trust a model's memory for
   APIs that changed this year).
3. **`svelte-autofixer`** — feed it a component; it returns issues/suggestions. **Loop until clean.**

> 🧠 **Why this matters for mastery:** Svelte's most powerful features (async, remote functions) are
> _moving_. The engineer who checks the spec ships correct code; the one who guesses ships a
> `2.61`‑era API into a `2.63` codebase. The MCP loop is how you stay current — this course was
> written with it.

## Exercises

1. Clone state from scratch: delete `node_modules`, run `nvm use`, `pnpm install`, `pnpm check`,
   `pnpm build`. Everything green? You own the machine.
2. Add a deliberate type error in a `.svelte` file (e.g. assign a `number` to a `string` prop). Show
   that `pnpm check` catches it but `pnpm dev` may not.
3. Open `pnpm-workspace.yaml`. Explain to a colleague what `allowBuilds` protects against.

## Mastery check

- Why does this repo pin an _exact_ Node version instead of a range?
- What does `svelte-kit sync` generate, and what breaks if you never run it?
- Which two location conventions guarantee code stays out of the client bundle?
- What is the autofixer loop and why is it non‑optional for experimental APIs?

Next: **[Module 01 — The Reactivity Mental Model →](./01-reactivity-mental-model.md)**
</content>
