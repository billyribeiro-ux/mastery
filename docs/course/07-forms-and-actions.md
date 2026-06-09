# Module 07 — Forms & Actions

> **Level: L4.** Goal: master the **classic** form‑actions model and progressive enhancement — both
> because you'll maintain it, and because it's the conceptual parent of remote `form` (Module 10).
> Reference: [Form actions](https://svelte.dev/docs/kit/form-actions), [`$app/forms`](https://svelte.dev/docs/kit/$app-forms).

## 7.1 Why server actions exist

A `<form>` that POSTs works without JavaScript. SvelteKit leans into that web‑standard baseline: define
**actions** on the server, and the same form works whether or not JS has loaded — then _enhance_ it for
a SPA‑like experience when JS is present. This is **progressive enhancement**, and it's the difference
between an app that's resilient and one that white‑screens on a flaky network.

## 7.2 Defining actions

Actions live in `+page.server.ts` as a `actions` export. `default` handles an unnamed form; named
actions handle `?/name`.

```ts
// src/routes/login/+page.server.ts
import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';

export const actions: Actions = {
	login: async ({ request, cookies }) => {
		const data = await request.formData();
		const email = String(data.get('email') ?? '');
		const password = String(data.get('password') ?? '');

		if (!email) {
			// return validation state to the page (NOT an exception)
			return fail(400, { email, missing: true });
		}

		const session = await authenticate(email, password);
		if (!session) return fail(401, { email, invalid: true });

		cookies.set('session', session.id, { path: '/', httpOnly: true, sameSite: 'lax' });
		redirect(303, '/dashboard');
	}
};
```

- **`fail(status, data)`** returns typed validation data to the page without throwing. It re‑renders the
  same page with `form` populated.
- **`redirect(303, …)`** on success (303 forces a GET on the new location).
- **`error(status, …)`** for unexpected failures (renders `+error.svelte`).

## 7.3 Consuming actions in the page

```svelte
<!-- +page.svelte -->
<script lang="ts">
	let { form } = $props(); // ActionData — the fail()/return value, or null
</script>

<form method="POST" action="?/login">
	<input name="email" value={form?.email ?? ''} />
	{#if form?.invalid}<p class="err">Wrong email or password.</p>{/if}
	<input name="password" type="password" />
	<button>Log in</button>
</form>
```

With **no JS**, the browser POSTs, the action runs, the page re‑renders with `form`. Already correct.

## 7.4 Progressive enhancement with `use:enhance`

`enhance` from `$app/forms` upgrades the form to submit via `fetch` — no full reload — while preserving
all the semantics:

```svelte
<script lang="ts">
	import { enhance } from '$app/forms';
	let submitting = $state(false);
</script>

<form
	method="POST"
	action="?/login"
	use:enhance={() => {
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			await update(); // apply the default behavior (update `form`, redirect, etc.)
		};
	}}
>
	<button disabled={submitting}>Log in</button>
</form>
```

The callback runs **before** submit; the returned function runs **after**, receiving `{ result, update,
formData, formElement, action, cancel }`. Call `update()` for default behavior, or `applyAction(result)`
for finer control. Without a callback, `use:enhance` already does the right thing.

> ⚠️ **Footgun:** if you provide a callback and never call `update()`/`applyAction()`, the form's `form`
> prop won't update and redirects won't apply — you've overridden the default and done nothing.

## 7.5 Validation

`fail()` carries field errors back to the page. For real schemas, validate server‑side with a Standard
Schema library (Valibot/Zod) and return issues via `fail`:

```ts
import * as v from 'valibot';
const Schema = v.object({ email: v.pipe(v.string(), v.email()) });

const parsed = v.safeParse(Schema, Object.fromEntries(await request.formData()));
if (!parsed.success) return fail(400, { errors: v.flatten(parsed.issues) });
```

> 🧠 **Always validate on the server.** Client validation is UX; server validation is security. Never
> trust the client. (Remote `form`, Module 10, builds schema validation into the API directly.)

## 7.6 Classic actions vs remote `form` — when to use which

| Concern             | Classic actions (this module)    | Remote `form` (Module 10)                      |
| ------------------- | -------------------------------- | ---------------------------------------------- |
| Coupling            | Tied to a route's `+page.server` | Defined in any `.remote.ts`, callable anywhere |
| Validation          | You wire it (`fail` + schema)    | Schema is a first‑class argument; typed issues |
| Type safety         | Generated `ActionData`           | End‑to‑end inferred types, no codegen          |
| Multiple per page   | Named actions (`?/x`)            | Any number of independent forms/commands       |
| Progressive enhance | `use:enhance`                    | Built‑in; spread the form object               |
| Stability           | **Stable**                       | **Experimental** (opt‑in flags)                |

> ✅ **Do** reach for classic actions when you want the stable, route‑bound model. Reach for remote
> `form` when you want a decoupled, schema‑validated, end‑to‑end‑typed mutation you can drop anywhere —
> which, post‑June‑2026, is the direction the framework is heading.

## Exercises

1. Build a login form with a named action, `fail()` validation, and a `redirect` on success. Verify it
   works with JS disabled (DevTools → disable JS).
2. Add `use:enhance` with a callback that toggles a `submitting` flag and calls `update()`. Then remove
   `update()` and observe the breakage.
3. Add Valibot validation server‑side; surface field errors in the page from `form.errors`.

## Mastery check

- Why does a SvelteKit form work before JS loads, and what exactly does `enhance` add?
- `fail` vs `redirect` vs `error` — when do you use each, and which throw?
- In an `enhance` callback, what happens if you never call `update()` or `applyAction()`?
- Give two reasons to choose remote `form` over a classic action, and one reason to stay classic.

Next: **[Module 08 — Remote Functions I: Foundations →](./08-remote-functions-part1-foundations.md)**
</content>
