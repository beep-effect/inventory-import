# Inventory import

[![fallow health](https://raw.githubusercontent.com/beep-effect/inventory-import/badges/health.svg)](https://fallow.tools/docs/analysis/health/)

People operate this repository. Agents write its code. I decide what gets built and which rules hold.
Agents write the changes. Hooks, the type check, the [repository laws](docs/laws.md) and CI refuse a change
that breaks a rule. I read decisions and evidence. Most patches I never read.

The measure I hold it to is [time to certainty](#time-to-certainty): how long an agent takes to get from
an edit to evidence that the change is right. If you are about to judge this repository, or send an agent
to, [REVIEWING.md](REVIEWING.md) says what I claim, what would show I am wrong and what is weak today.

The app is the worked example. It is for an operations admin at a warehouse who is moving off spreadsheets:
load inventory items in bulk from a messy .csv or .xlsx, see what was fixed for you, settle what is wrong in
the app, and know exactly what got in.

I built the importer as a one-hour interview take-home. I kept it as a [reference](docs/reference.md) for
the agents that write code here and in my other projects. The [explorations](explorations/README.md) and
[goals](goals/README.md) describe where the work is going.

[Time to certainty](#time-to-certainty) · [Reviewing](REVIEWING.md) · [Run the app](#run-it) · [Verify a change](#verify-a-change)

![The review: a proposal with its Why? card](docs/qa/review-why.webp)

The review of the messy file: what needs a decision, with who proposed each change, how sure, and on what evidence.

![The result: what got in and what did not](docs/qa/result.webp)

The result: imported and not imported add up to the rows in the file, each row left out with its reason.

## Time to certainty

Agents write the code here. I still care how it's written. I want the next agent to follow the same
architectural boundaries and make the same choices I'd make in review, even when I never read the patch.

The metric I care about most is **time to certainty**. The clock starts when an agent makes a change.
It stops when the agent has evidence that the change does what I asked and follows the rules of this
repository. Time spent finding and fixing mistakes counts.

When I wrote code by hand, keeping track of this many rules slowed me down. Now I put as much of my
engineering taste as I can into hooks, strict lint rules, type checks and [repository laws](docs/laws.md).
That back pressure lets a new agent find out on its first edit what I'd ask it to change in review.
I judge onboarding by how soon that agent can make a correct change and verify it.

An edit hook can [repair an Effect import](docs/standards/effect-imports.md) on the spot. That settles
the import. How do I know a workflow will accept a corrected submission after it refused the first one?
We once had two runners that gave different answers. Now
[the same test](packages/foundation/modeling/workflow/test/WorkflowAgreement.test.ts)
sends both runners the correction and checks that each records one approval and runs the action once.

I learned to optimize for time to certainty in Beep Effect. Across all branches, we merged
[218 pull requests in July 2026](https://github.com/beep-effect/beep-effect/pulls?q=is%3Apr+merged%3A2026-07-01..2026-07-31)
and [1,201 in November](https://github.com/beep-effect/beep-effect/pulls?q=is%3Apr+merged%3A2026-11-01..2026-11-30).
What convinced me was seeing the code get better while we paid down debt and shipped features faster.

## Run it

Use Bun 1.4.4, curl, and flock. Portless runs on Node.js v24 and above. Bun installs the pinned Portless binary with
the workspace. The app runs with local test accounts and can start with Docker stopped.

```bash
bun install --frozen-lockfile && bun run dev
```

On the first launch, follow the one-time certificate setup. [Local development in a worktree](docs/local-development.md)

The install registers the plan merge driver and merge commit hooks in this clone. For an existing clone, run
`bun run beep conflicts install` once. With Git 2.54 or later, a local merge runs `bun run beep docs commands --write`
and `bun run beep docs map --write` and stages both pages. If either page changes, Git pauses with the pages staged. Run `git merge --continue` to
include them in the merge commit. If Git stops on a source conflict,
resolve it, stage the resolution and run `git merge --continue` or `git commit`. That commit runs the same generators.
On older Git, use `git merge --no-commit` and run `bun run beep conflicts regenerate` before committing.

In a local clone of this repository, `bun install` also [shares merged hooks across worktrees](docs/agents.md#share-hook-programs-across-worktrees).
It uses the last fetched `origin/main` and enables five-minute background updates when a systemd user
manager is available. To keep checkout-local hooks, run `git config --local beep.autoShareHooks false`
before installing.

Open the checkout-specific HTTPS URL Portless prints once the site is ready. In development the app opens signed in
as Dana Whitfield, admin of Example Works (test). The other test accounts are in the menu under her name.
`bun run dev` starts the site and model Workers through Alchemy so two tabs see each other's changes live.
The SQLite database lives under `.alchemy/` and keeps its data across restarts. Bun is the workspace package
manager (`packageManager` in `package.json`, one `bun.lock`).

Both sample files are in [`apps/inventory/public/samples/`](apps/inventory/public/samples/). What to try first, on
the brief's messy file (`apps/inventory/public/samples/items_messy.csv`, 200 items):

1. On Import, press "Use items_messy.csv". The review opens: 200 rows read, 20 values fixed for you (press
   "auto-fixed" to see each one, with "Why?" and an undo), and the views Needs a decision 24, Cannot import 21,
   Ready 155.
2. Under Cannot import, press "Fix dimensions" on row 91, type a height and save: Ready becomes 156. Ctrl+Z takes it
   back, Ctrl+Y redoes it. Under Needs a decision, open "Why?" on a proposal, accept one group, pick a reading of a
   date. Then press the button that says how many items it will import, and confirm.
3. The result counts what was stored, lists every row not imported with its reason, and offers the download. On
   Items, search "Fiberglass Crate": two items. Load the same file again: nothing is created twice, and the rows still open wait. Back on
   the result, take the import back.

`apps/inventory/public/samples/items_clean.csv` (25 items, "Use items_clean.csv") imports as it is: all 25 Ready,
nothing to decide.

AI features are optional. To turn them on, copy `apps/inventory/.dev.vars.example` to `apps/inventory/.dev.vars` and add an OpenRouter key. Without a key the app says so and uses its non-AI path.

On the `bun run dev` HTTPS origin, `/api/v1/docs` shows the Scalar API reference with two documents to pick
from: "Inventory API" and "Authentication" (Better Auth's routes, from `/api/auth/open-api/generate-schema`, in
development only). The Inventory API's OpenAPI document is at `/api/v1/openapi.json` in development and production. Logs: `LOG_LEVEL` and `LOG_FORMAT` in `.dev.vars` (valid
values in `.dev.vars.example`). After pulling a change to `apps/inventory/migrations/20261118191225_0001_init/migration.sql`, stop `bun run dev`,
delete `.alchemy/state` and `.alchemy/local` at the root, and start it again.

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

Under `bun run dev`, "Create an account" makes a new person who waits until an admin adds them on People or
[an organization is founded for them](docs/local-development.md#people-and-organizations). In the lightweight
app (`bun run --cwd apps/inventory dev`) an admin can add them too, but nobody can found an organization. Someone in
two organizations switches in the menu under their name.

Sessions are signed with `BETTER_AUTH_SECRET`. The first `bun run dev` writes a random one into `apps/inventory/.dev.vars`
(git-ignored) when that file has none, so there is nothing to set up; to make your own, run `openssl rand -base64 32`
(`.dev.vars.example` has the line). A deployed copy gets its own from the stack in `packages/infra`, which mints one for each stage; a production build
refuses to start without it.

New passwords can be checked against known data breaches (Have I Been Pwned: only the first five characters of the
password's SHA-1 hash are sent). `PWNED_PASSWORD_CHECK` turns it on: on in a production build, off in development.
While it is on, sign-up is refused whenever the service cannot be reached (no connection, or a network that blocks it),
so turn it on locally only with a connection. The test accounts are offered while `TEST_ACCOUNTS` is on (development;
off in a production build). [docs/auth.md](docs/auth.md) says how it is wired.

### Optional telemetry

Run `bun run beep app telemetry up` in the checkout to start its Grafana and OpenTelemetry collector in Docker.
Open the printed Grafana HTTPS URL. The root Inventory dev stack picks up the collector automatically, even when
Inventory is already running. `bun run beep app telemetry down` stops this checkout's collector and discards its
telemetry data. [Follow an import in Grafana](docs/observability-queries.md)

### ERP vocabulary browser

Open the searchable class tree and term graph locally from a production build:

```sh
bun run --cwd apps/taxonomy build
bun run --cwd apps/taxonomy preview
```

Open the HTTPS URL Portless prints. Select **Party**, open **Entity Graph**, and follow **Person**. The address bar holds the
selected term and view. For development, `bun run --cwd apps/taxonomy dev` builds the vocabulary index and starts Vite.

## Find your workspace

| If you need to… | Start here |
| --- | --- |
| Run the import or trace an HTTP request | [Inventory site and API](apps/inventory/README.md) |
| Change how rows are reviewed | [Catalog screens](packages/catalog/web/README.md) and [import rules](packages/catalog/domain/README.md) |
| Investigate a permission or sign-in issue | [Access host](packages/access/host/README.md) |
| Trace a model allowance across tabs | [Model Worker](apps/model/README.md) and [usage domain](packages/usage/domain/README.md) |
| Preview reference material | [API documentation](apps/docs/README.md) or [ERP vocabulary](apps/taxonomy/README.md) |
| Add a package or change a repository check | [Repository CLI](packages/tooling/tool/cli/README.md) and [package conventions](docs/standards/new-packages.md) |

For other workspaces, follow the globs in [package.json](package.json) and open the local README.
Agents should read [AGENTS.md](AGENTS.md) before editing.

### What is in the repository

What the starter held, now turned to the brief's inventory item:

- The frame (sidebar, breadcrumb, page header; the sidebar lists only screens that exist), and sign-in with Better
  Auth on D1: organizations, roles, sessions, rate limits, one-click test accounts.
- An import in four steps (`packages/catalog/web/src/`): upload in pieces, match columns, review every row with the
  review region (`docs/review-table.md`), and a result counted from what is stored, with a take-back.
- The Items page (paged by the server, one forgiving search box, a table assistant), Activity and People.
- One AI service on `effect/ai` and OpenRouter (`@beep/openrouter`) with one daily allowance of model calls; without a
  key its rules answer.
- The toolchain: Vite, React, Tailwind, a kit of components on ui-sdk (`@ui-sdk/react`) with tablecn's data table
  and data grid (MIT; `docs/kit.md` says what was changed), Effect, Wrangler, Vitest, a .csv and .xlsx reader, and syncpack.
- Alchemy, for hosting: a build of one commit of its `main`, kept as files in `vendor/alchemy` (Apache-2.0, each
  file with its own licence and notice; [vendor/alchemy/README.md](vendor/alchemy/README.md) says the one change
  made to them and why they are kept here).
- Two design lints in `bun run check` that hold every screen to the theme and its components.
- `CLAUDE.md`, and the skills and agents my coding agent works from. Twenty-one skills come from my monorepo
  beep-effect. Others were written here or come from other authors, some with changes.
  [.agents/skills/README.md](.agents/skills/README.md) records where most of them come from and their licences.
- Better Auth's six skills and its docs server (read only), for sign-in work. Their repository has no licence file.
- `docs/`: my standards for this work, each rule with its check, and guides to the kit and the review region.
- `explorations/` and `goals/`: plain-markdown packets for planned work, checked by `bun run beep docs check`.
- The skills, documentation and practices in this repository come from years of building software, including Rocket
  Inventory, a warehouse-management product I designed, built and led, where I designed its inventory import and
  review features.

### How it is put together

A bun workspace driven by Turborepo, with one app, its own CSV package and a vendored subset of beep-effect's kit
packages so far. `bun run dev` runs the app's two Cloudflare Workers locally in workerd through Alchemy: the site's,
next to the React app, both built by one Vite config in `apps/inventory`, and the model's (`apps/model`) beside it.

```
packages/catalog/            The catalog context: contract (schemas, API groups), domain (pure rules, ports),
                             host (D1 adapters) and web (screens)
packages/access/             The access context, in the same four packages
apps/inventory/src/api/      The HTTP contract, shared by server and browser (Effect HttpApi)
apps/inventory/src/server/   Worker: composition, group Layers, settings, the model service's setup
apps/inventory/src/web/      React 19, Tailwind 4, ui-sdk, Effect atoms
apps/inventory/migrations/   D1 (SQLite) schema
packages/foundation/         @beep/csv and @beep/xlsx (the CSV and Excel readers and writers) and @beep/identity (package names);
                             @beep/types, @beep/schema and @beep/utils are vendored from beep-effect and hash-checked
packages/infra/              What is deployed, per stage: the stage plan and the two Alchemy stacks
turbo.json                   check, lint, test, test:slow, build and dev per package; format, docs and key checks at the root
```

The browser calls the API through a client derived from the contract in `src/api/`, so payloads and errors are typed
end to end. Storage is Cloudflare D1.

A package names its schemas, services and domain blocks from `src/internal/identity.ts`, with
`export const $I = Identity.make("<npm name>")`. Use `$I.id("Name")` where a constructor takes a string,
`$I.annotate("Name", { description })` in a plain schema's pipe and `$I.named("Name", { description })`
for a block's record or the wire side of a schema ([Identity](docs/standards/identity.md)).

### New to Effect

Effect runs the server because it gives a lot for little code. Every request and every function written with
`Effect.fn` is a span, and log lines carry who acted: the identity middleware stamps them, and one short file sets
the log format (`src/server/Observability.layer.ts`). In development Effect DevTools can show the spans, the browser's and the
Worker's (`.dev.vars.example`), and `bun run beep app telemetry up` sends them to a local Grafana. Errors a caller can act on
are part of each function's type, so a missing case fails the type-check, not a request. One contract serves the
server and the browser. Start with `src/api/v1/Api.contract.ts`, then `packages/catalog/host/src/ItemPages.adapter.ts`, then
`src/server/App.handlers.ts` (all under `apps/inventory/`).

## Verify a change

Run `bun run check` from the root for the normal development checks. For a narrower first pass, run
`bun run check` inside the workspace you changed and follow its README. The two commands have different scopes.

| Command | What it does |
| --- | --- |
| `bun run dev` | App and API at the printed HTTPS URL, signed in as the first test account. The two Workers keep their local data across restarts. |
| `bun run check` | Through turbo: type-check with Effect diagnostics, lint (including two design lints), the fast tests, the proofs of the review's model ([docs/verify.md](docs/verify.md)), format check, the docs check and the repository's own rules (no deprecated API is used, among them); a second run with nothing changed replays from the cache |
| `bun run check:full` | `check` plus Verify's search of the whole model, the slow tests and the production build |
| `bun run test` | Every test: fast, the proofs, the search and slow (Vitest, on Node) |
| `bun run db:reset` | Start plain Vite's database (`bun run --cwd apps/inventory dev`) again empty; `bun run dev`'s is under `.alchemy/`: stop it and delete `.alchemy/state` and `.alchemy/local` |
| `bun run start` | The production build at the printed HTTPS URL, with every security header and Cloudflare-style compression (`PREVIEW_COMPRESSION=off` sends the raw bytes). |
| `bun run --cwd apps/inventory build:report` | The production build, and what each of its chunks is made of (`.scratch/bundle/client.html`, a treemap) |
| `bun run beep app auth schema` | After a change to Better Auth's options, prints the migration it still needs (Node 22.18 or newer) |
| `bun run beep deps update` | Moves every dependency of every package to its newest version, except the ones held back with a reason in `.syncpackrc.json`, then installs. `--dry-run` only says what would move |
| `bun run version-sync` | Checks that every version written in more than one place equals its one source; `-- --write` rewrites the places that differ |
| `bun run config-sync` | Writes the configuration that follows from the workspaces (syncpack's sources, tsconfig references, each package's scripts); `bun run config-sync --check` only compares ([docs/sync-commands.md](docs/sync-commands.md)) |
| `bun run beep scratch new <name> --template probe` | Starts an experiment in `scratchpad/experiments/<name>`, from a template whose test already passes (`probe`, `service`, `screen`, `verify`, `served`). `bun run beep scratch test`, `bun run beep scratch check` and `bun run beep scratch list` run, type-check and list the experiments; `bun run beep scratch graduate` and `bun run beep scratch drop` end one ([docs/scratchpad.md](docs/scratchpad.md)). No check, build or deploy reads the scratchpad |
| `bun run beep release cut minor` | Paused: no deployments until further notice. Cuts `release/<major>.<minor>` from `main`, sets the app's version, writes the notes, runs `check:full`, commits and tags; pushes nothing and prints the one push that sends branch and tag together; production deploys once CI passes on the branch and the deploy is approved. `patch` on a release branch tags a cherry-picked fix ([releasing](docs/releasing.md)) |
| `bun run beep infra setup --test-stage` | Paused: no deployments until further notice, so only `--dry-run` runs. For the repository's owner, at his own terminal: what a first deploy needs (Cloudflare account, Alchemy profile, state store), then a plan he reads and a test stage deployed on his yes. `--staging` sets up what GitHub must hold and `--production` deploys production; `--dry-run` prints the steps and starts nothing ([goals/infra/PLAN.md](goals/infra/PLAN.md)) |
| `bunx alchemy deploy --stage <name>` | Paused: no deployments until further notice, and the stack refuses. Host it on Cloudflare by hand: the stack in `packages/infra` makes the database and the Worker. A test stage (`test_<user>`) needs a Cloudflare login only. Any other stage reads a secret, which the stack asks 1Password for from the references in `packages/infra/env/op.env`, so its Alchemy profile must reach 1Password too, unless the variable is already set in the shell ([goals/infra/PLAN.md](goals/infra/PLAN.md) has the steps, in order) |

## Help and security

For setup problems, start with [local development](docs/local-development.md). For unexpected access,
check the [sign-in guide](docs/auth.md) and the safeguards below.

### Secrets and security

- **Secrets** are read on the server only. Locally they come from `apps/inventory/.dev.vars`, which is git-ignored.
  `.dev.vars.example` explains what a real project would do instead (a secrets manager at start-up, the platform's
  encrypted store when deployed). `bun run check` fails when a string shaped like an OpenRouter or Anthropic key, or a
  private key, appears in any file git would commit (`bun run beep laws keys`).
- **Security headers** are set for every response in the production build: a content security policy with no inline
  scripts, HSTS, `nosniff`, no framing, a strict referrer policy, same-origin opener and resource policies and
  `Cross-Origin-Embedder-Policy: require-corp` (`public/_headers` for the app, `src/server/Security.rules.ts` for the API).
  The Vite dev server does not send the app's, because hot reload needs inline scripts; `bun run start` serves the
  production build with them. A write sent from another site is refused, and no other origin may read the API.
- **Observability**: every request and every named Effect is a span, and log lines written inside a handler carry
  the actor and organization (the per-request access line does not). Logs are JSON in production for Cloudflare's
  Workers Logs. Spans leave the Worker one request at a time, after the answer (`src/server/RequestTelemetry.service.ts`):
  a client built once for the isolate goes silent after the first request. With `OTEL_EXPORTER_OTLP_ENDPOINT` set,
  traces, metrics and logs go to that collector, the browser's through `/api/otlp` on the app's own origin.
- **Identity** comes from the session cookie only (HttpOnly, SameSite=Lax, Secure in production). Permissions and
  tenancy are enforced on the server. [docs/auth.md](docs/auth.md) lists each security setting.

Scaffolded with create-beep-app 0.1.0: base, design-lints, docs, agent-kit, telemetry. The starter's time-boxed
workflow (clock, checkpoints, packing, the session record) was removed once the timed build was over.

## Project history

This began as a one-hour take-home project. The first commit here is the app as I submitted it (v0.6.1), without
the company's brief and without the record of my working session; the two sample files are theirs. Everything after
that commit is later work.

Another project's agent reads this repository at the branch `reference`: the last commit of `main` whose CI passed,
which only CI moves ([docs/reference.md](docs/reference.md)).

Read [DECISIONS.md](DECISIONS.md) first. It says what was built, what was cut, and the product decisions behind the
import. [docs/architecture.md](docs/architecture.md) draws the data model, a row's path through the import and the
layers. Where the repository is going is in [explorations/](explorations/README.md) (questions being shaped, with
their research and decisions) and [goals/](goals/README.md) (work with a definition of done).

### What this started from

- This app is built on my own project starter: the frame, sign-in with organizations and roles, a four-step import
  of an example record with a review, undo and take-back, a searchable table with an assistant, and the toolchain.
- My own earlier app, stockroom, was the reference for the model suggestions: its guard and its way of turning a
  stored suggestion into a proposal were taken and rewritten for items (DECISIONS.md lists the files).
