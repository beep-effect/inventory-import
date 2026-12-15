# Outside Grade

TODO: one sentence on what this app does and who it is for. This page stays short: what the app is,
how to run it and what to try first come before anything else.

## Run it

Needs Bun and Node 22 or newer. Nothing else: no Docker, no accounts, no keys. In a fresh clone, one command installs
and starts it:

```bash
bun install && bun run dev
```

Open http://localhost:5173. In development the app opens already signed in, as the first test account, Dana
Whitfield, admin of Example Works (test); the others are one click away in the menu under her name. The
database is a local SQLite file created on first run. `npm install && npm run dev` works too. Both lockfiles are
committed.

What to try first, on the sample file (`public/samples/records.csv`, also as `.xlsx`):

1. On Import, press "Use records.csv". The rows go up in pieces, and the review opens with the rows that need
   you: an empty code, a unit written two ways ("ea", "kg"), one code on two rows with different values, a date that
   reads two ways ("03/04/2026") and a quantity with a comma ("1,250").
2. Accept the "kg" proposal for its group, pick a reading of the date, keep one of the two rows, leave one out, undo
   and redo; then press the button that says how many records it will import. The result counts what was stored.
3. On Records, search "brakcet" (one letter wrong) and ask the assistant "sort by quantity descending and only
   Kilogram": with no key its rules answer, and it says so. Load the same file again: nothing is created twice.
   Back on the result, take the import back.

TODO(after turning Record into your app's thing): the same three steps on your own sample file, each one
walked in the browser exactly as written here.

AI features are optional. To turn them on, copy `.dev.vars.example` to `.dev.vars` and add an OpenRouter key (or a
Vercel AI Gateway key). Without a key the app says so and uses its non-AI path.

The API reference (Scalar) is at http://localhost:5173/api/v1/docs while `bun run dev` runs; the OpenAPI document is
at `/api/v1/openapi.json` in development and production. Logs: `LOG_LEVEL` and `LOG_FORMAT` in `.dev.vars` (valid
values in `.dev.vars.example`). After pulling a change to `migrations/0001_init.sql`, run `bun run db:reset` once.

| Command | What it does |
| --- | --- |
| `bun run dev` | App and API on http://localhost:5173, signed in as the first test account in development |
| `bun run check` | Type-check with Effect diagnostics, lint, format check and the fast tests |
| `bun run check:full` | Type-check with Effect diagnostics, lint, format check, every test, and a check of `docs/` |
| `bun run test` | Every test, fast and slow (Vitest, on Node) |
| `bun run db:reset` | Start again with an empty database (restart `bun run dev` afterwards) |
| `bun run preview` | The production build on http://localhost:4173, with every security header, compressed as Cloudflare compresses it (`PREVIEW_COMPRESSION=off` sends it as it is) |
| `bun run build:report` | The production build, and what each of its chunks is made of (`.scratch/bundle/client.html`, a treemap) |
| `bun run auth:schema` | After a change to Better Auth's options, prints the migration it still needs (Node 22.18 or newer) |
| `bun run deploy:setup`, then `bun run deploy` | Host it on Cloudflare (both need a Cloudflare login) |

### Signing in

Sign-in is real: Better Auth, with email and password, sessions, organizations and three roles. Nobody has to sign
up: `bun run dev` adds five test accounts in two organizations, and the sign-in page offers each in one click (their
password is `local-test-password`). In development the app signs in as the first of them by itself, through a real
session, unless you signed out in that tab; a production build always shows the sign-in page and offers none:

| Email | Role |
| --- | --- |
| `dana@example-works.test` | admin of Example Works (test), viewer of Sample Supply Co. (test) |
| `marcus@example-works.test` | editor, Example Works (test) |
| `priya@example-works.test` | viewer, Example Works (test) |
| `elena@sample-supply.test` | admin, Sample Supply Co. (test) |
| `tom@sample-supply.test` | editor, Sample Supply Co. (test) |

"Create an account" makes a new person and their own organization, which they are the admin of. Someone in two
organizations switches in the menu under their name.

Sessions are signed with `BETTER_AUTH_SECRET`. The first `bun run dev` writes a random one into `.dev.vars`
(git-ignored) when that file has none, so there is nothing to set up; to make your own, run `openssl rand -base64 32`
(`.dev.vars.example` has the line). A deployed copy needs `wrangler secret put BETTER_AUTH_SECRET`: a production build
refuses to start without it.

New passwords can be checked against known data breaches (Have I Been Pwned: only the first five characters of the
password's SHA-1 hash are sent). `PWNED_PASSWORD_CHECK` turns it on: on in a production build, off in development.
While it is on, sign-up is refused whenever the service cannot be reached (no connection, or a network that blocks it),
so turn it on locally only with a connection. The test accounts are offered while `TEST_ACCOUNTS` is on (development;
off in a production build). [docs/auth.md](docs/auth.md) says how it is wired.

### Optional: HTTPS in development

`bun run dev:https` serves the app over HTTPS with a certificate for localhost, so it behaves as a deployed copy (an
`https:` origin, Secure cookies, HSTS). It is not needed: `bun run dev` is the normal way. It needs
[mkcert](https://github.com/FiloSottile/mkcert); the first run makes a certificate in `.wrangler/certs`. Run
`mkcert -install` once if you want the browser to trust it without a warning (it adds mkcert's local authority to
your trust store, so it is your call). To use your own certificate instead, set `DEV_HTTPS_CERT` and `DEV_HTTPS_KEY`
to its PEM files. Pass Vite options after `--`: `bun run dev:https -- --port 5174`.

## What is in the repository

A working app around a neutral example record (a code, a name, a quantity in a unit, a price, a date and a note):

- The frame (sidebar, breadcrumb, page header; the sidebar lists only screens that exist), and sign-in with Better
  Auth on D1: organizations, roles, sessions, rate limits, one-click test accounts.
- An import in four steps (`src/web/pages/import/`): upload in pieces, match columns, review every row with the
  review region (`docs/review-table.md`), and a result counted from what is stored, with a take-back.
- The Records page (paged by the server, one forgiving search box, a table assistant), Activity and People.
- One AI service on the Vercel AI SDK with one daily allowance of model calls; without a key its rules answer.
- The toolchain: Vite, React, Tailwind, every shadcn/ui component and more from Dice UI's and tablecn's registries
  (MIT; `docs/kit.md` says what was changed), Effect, Wrangler, Vitest, a .csv and .xlsx reader, and syncpack.
- `CLAUDE.md`, and the skills and agents my coding agent works from. Some skills are mine (`/references`, `/verify`,
  `/qa`); the rest are vendored
  unchanged, and [.agents/skills/README.md](.agents/skills/README.md) credits each author and licence.
- Better Auth's six skills and its docs server (read only), for sign-in work. Their repository has no licence file.
- `docs/`: my standards for this work, each rule with its check, and guides to the kit and the review region.
- A session record. `bun run session` turns the hook-written log into `docs/session/`.
- The skills, documentation and practices in this repository come from years of building software, including Rocket
  Inventory, a warehouse-management product I designed, built and led, where I designed its inventory import and
  review features.

## How it is put together

One package, one runtime. `bun run dev` runs a Cloudflare Worker locally in workerd, next to the React app.

```
src/domain/   Schemas and pure rules (Effect Schema)
src/api/      The HTTP contract, shared by server and browser (Effect HttpApi)
src/server/   Worker: services, handlers, identity, the AI service
src/web/      React 19, Tailwind 4, shadcn/ui, TanStack Query
migrations/   D1 (SQLite) schema
```

The browser calls the API through a client derived from the contract in `src/api/`, so payloads and errors are typed
end to end. Storage is Cloudflare D1.

### New to Effect

Effect runs the server because it gives a lot for little code. Every request and every function written with
`Effect.fn` is a span, and log lines carry who acted: the identity middleware stamps them, and one short file sets
the log format (`src/server/Observability.ts`). In development Effect DevTools can show the spans, the browser's and the
Worker's (`.dev.vars.example`). Errors a caller can act on
are part of each function's type, so a missing case fails the type-check, not a request. One contract serves the
server and the browser. Start with `src/api/v1/Api.ts`, then `src/server/Records.ts`, then
`src/server/handlers.ts`.

## Secrets and security

- **Secrets** are read on the server only. Locally they come from `.dev.vars`, which is git-ignored.
  `.dev.vars.example` explains what a real project would do instead (a secrets manager at start-up, the platform's
  encrypted store when deployed).
- **Security headers** are set for every response in the production build: a content security policy with no inline
  scripts, HSTS, `nosniff`, no framing, a strict referrer policy, same-origin opener and resource policies and
  `Cross-Origin-Embedder-Policy: require-corp` (`public/_headers` for the app, `src/server/security.ts` for the API).
  The Vite dev server does not send the app's, because hot reload needs inline scripts; `bun run preview` serves the
  production build with them. A write sent from another site is refused, and no other origin may read the API.
- **Observability**: every request and every named Effect is a span, and log lines written inside a handler carry
  the actor and organization (the per-request access line does not). Logs are JSON in production for Cloudflare's
  Workers Logs. Spans leave the Worker one request at a time, after the answer (`src/server/RequestTelemetry.ts`):
  a client built once for the isolate goes silent after the first request.
- **Identity** comes from the session cookie only (HttpOnly, SameSite=Lax, Secure in production). Permissions and
  tenancy are enforced on the server. [docs/auth.md](docs/auth.md) lists each security setting.

Scaffolded with create-beep-app 0.1.0: base, docs, agent-kit.
