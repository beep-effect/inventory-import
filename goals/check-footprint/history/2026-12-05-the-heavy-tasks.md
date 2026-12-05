---
type: History
title: The heavy tasks, two parts of three
description: The catalog host's nine slow files moved to test:slow where its sibling hosts keep theirs, the app's build found to type-check with a compiler the check does not run, and the src-only type check prepared for Benjamin's answer.
date: 2026-12-05
---

# The heavy tasks, two parts of three

Step 10 has three parts. Two are here. The third, the src-only type check, waits on
[Benjamin's open decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md);
what it would touch is listed below, so it can be built once he answers. Nothing here was run: a baseline was
being measured on the workstation, so every claim below comes from the files and from `turbo run ... --dry=json`,
which starts no task. CI is the check.

## The catalog host's slow files

`@inventory/catalog-host` already had the two projects of `vitest.shared.ts` (`fastAndSlow`) in its
`vitest.config.ts`, but its `test` script was `vitest run` with no project, so it ran both. Its siblings
`@inventory/access-host`, `@beep/d1` and `@beep/better-auth` have the same config with
`"test": "vitest run --project fast"` and `"test:slow": "vitest run --project slow"`. The catalog host now has those
two lines. Its nine `test/*.slow.test.ts` files (CatalogTables, Confirm, DraftStore, Items, MatchRetry, Suggestions,
TakeBack, UploadTiming, Uploads) are the slow project's files (`slowTests`, `test/**/*.slow.test.ts`); the fast
project excludes exactly those.

The parity test of `create-package` (`CreatePackageParity.test.ts`) compares a made context host's script names
with the catalog host's. A made host has no slow test yet, so `scripts.test:slow` is named there as a key only the
sibling has, "comes with the first slow test", as the D1 driver's and the CLI's cases already say.

Where the nine files run now:

| Run | What it runs | Read from |
| --- | --- | --- |
| `bun run check` | `check lint test prove` (`tierTasks("loop")`); the catalog host's `test` is `vitest run --project fast` | `CheckTier.schema.ts`; the dry run below |
| `bun run check:full` | the full tier, which names `test:slow` | `CheckTier.schema.ts` |
| CI, "Slow tests and the data grid" (half 2/2) | `turbo run test:slow test:live` with no filter, so every package's `test:slow` | `.github/workflows/ci.yml`, the `slow` job |
| CI, the slow job's profile | runs when a change reaches a workspace that has a `test:slow` script; the catalog host now has one | `CheckProfile.schema.ts`, `jobs.slow` |
| The pre-push hook, "CI slow tests (2/2)" | `turbo run test:slow` with no filter, behind the same profile | `PrePushPlan.task.ts` |

No workflow file changed, so no fingerprint in the hook's plan changed. No `PrePush*.ts` file changed: the hook
names no list of slow packages.

The dry runs, at the branch's head:

- `bunx turbo run check lint test prove --dry=json`: `@inventory/catalog-host#test` is `vitest run --project fast`
  (hash `fef861e781caca72`); no task of the run is `test:slow`.
- `bunx turbo run test:slow --dry=json`: the tasks with a command are `@beep/better-auth`, `@beep/d1`,
  `@beep/repo-cli`, `@inventory/access-host`, `@inventory/app`, `@inventory/catalog-host` (`vitest run --project
  slow`, hash `b97f71537950ad43`) and `@inventory/model-app`.

No hash experiment was needed: no task's inputs were narrowed and nothing was made cacheable. `test:slow` is the
existing task with the existing inputs.

What it saves, not measured: nine workerd starts and fresh databases out of every `bun run check` that runs the
catalog host's tests. The orchestrator's measure, once the baseline is taken:
`bun run beep check run --tier loop -- --filter=@inventory/catalog-host --force`, beside the same on main.

## The app's build, checked once

What each run type-checks of the app (`apps/inventory`, whose `tsconfig.json` references its seven projects; every
project has `noEmit` from `tsconfig.base.json`):

| Run | `@inventory/app#check` | `@inventory/app#build` |
| --- | --- | --- |
| `bun run check` (loop tier) | yes | no: the tier names no `build`, and no task it runs depends on one (dry run above) |
| `bun run check:full` and `check packages` (CI's "all but the two longest", the hook's "CI packages (other workspaces)") | yes | yes |

So within one run the app is type-checked twice only where `build` runs, and the two are different compilers:

- `check` is `tsrs -b --fast`: tsrs 7.1.0-beta, the Rust port, with its fast preset (adaptive checker counts and
  its own caches). Its README says it aims at conformance and lists "known gaps" and diagnostic differences from
  pinned TypeScript.
- `build` begins with `tsc -b --builders 2 --checkers 1`: TypeScript 7.0.2 as effect-tsgo patches it, the pinned
  compiler. Nothing else in any check runs it (`typecheck:tsc` is in no task).

Same program and same options, a different compiler. That is what the build's compile proves and the check's does
not: that the pinned TypeScript accepts the app. It emits nothing (`noEmit`; `vite build` compiles with its own
transform and checks no types). ci-speed's step 11 came to the same conclusion and kept it
([ci-speed PLAN](../../ci-speed/PLAN.md), "Step 11"). The type-aware lint does not type-check the app again: the
app's `lint` is plain `oxlint`, with no `--type-aware` or `--type-check`.

**So nothing was removed.** There is no second run of the same type check of the same program within one check.
The build's memory was already bounded the day before ([the app's build compiler](2026-12-04-the-app-build-compiler.md)).
Dropping either compiler would check less, which only Benjamin can decide (see below).

## Prepared: the src-only type check

Counted from the tsconfig files at this branch's base, `extends` and options compared as written: 39 workspaces
have a `tsconfig.test.json` beside their `tsconfig.json`. In **30** the two have identical compiler options and the
first's files (`src`) are all in the second's (`src`, `test`). The audit said 28 of 40; the difference is not
explained here (the packages added since the audit was read would account for it, not checked).

The 30, each with `check` = `tsrs -p tsconfig.json && tsrs -p tsconfig.test.json` (the ontology runs the two the
other way round):

- Contexts: `@inventory/access-contract`, `@inventory/access-domain`, `@inventory/access-host`,
  `@inventory/agent-briefings-host`, `@inventory/catalog-contract`, `@inventory/catalog-domain`,
  `@inventory/catalog-host`, `@inventory/usage-contract`, `@inventory/usage-domain`
- Drivers: `@beep/agent-record-ingest`, `@beep/better-auth`, `@beep/d1`, `@beep/duckdb`, `@beep/openrouter`
- Foundation: `@beep/agent-record-model`, `@beep/csv`, `@beep/identity`, `@beep/schema`, `@beep/utils`,
  `@beep/vocabulary`, `@beep/xlsx`, `@beep/cli-help`, `@beep/locale`, `@beep/observability`, `@beep/types`
- The rest: `@beep/infra`, `@inventory/kernel`, `@inventory/ontology`, `@beep/agent-record`, `@beep/repo-cli`

The nine whose options differ keep both programs whatever is chosen: `@inventory/app` (a build of seven projects),
`@inventory/model-app`, `@inventory/taxonomy`, `@inventory/catalog-web`, `@inventory/client`, `@beep/browser`,
`@beep/test-throw`, `@inventory/form`, `@inventory/review`: their test program adds Node or Worker types the source
must not see.

What the change would touch, if he chooses one program:

1. The 30 `package.json` files: `check` becomes `tsrs -p tsconfig.test.json`. `tsconfig.json` stays: editors, the
   documentation extractor and the other tools read it.
2. `create-package` (`CreatePackage.data.ts`): the `check` it writes for a family whose two configs match. Its
   parity test compares script names, not their text, so it needs no exception.
3. The law. The boundaries law (`Boundaries.check.ts`) already reads every import specifier under each package's
   `src` and `test`; a source specifier that resolves into the package's own `test/` is refused there. It is not
   enough alone: two of the 30 declare ambient modules under `test/` (`packages/catalog/domain/test/raw.d.ts` and
   `packages/infra/test/raw.d.ts`, each `declare module "*?raw"`). In one program, a source file could import
   `"x?raw"` and type-check by that test-only declaration with no import of `test/` at all. So the law also refuses
   a `/// <reference>` into `test/`, and a `declare module` or `declare global` in a test file of these packages
   (or a source specifier only such a declaration answers). Read with `grep`: no source file of the 30 imports
   from `test/` or references it. The ontology's source imports `?raw` files, answered by its own
   `src/raw.d.ts`, not by a test's. Two test files of the CLI (`Shapes.test.ts`, `ShapeRules.test.ts`) hold
   `declare module` and `declare global` as text inside fixtures, so the law reads declarations from the parsed
   file, not by matching lines.
4. `docs/laws.md` or the boundaries law's doc block, for the new rule, and `TurboCache.test.ts` only if a task's
   inputs change (they do not: `check` keeps its inputs).

What it would save, from the audit: 30 of 76 type-check programs, each about 2,900 files loaded and 0.5 GiB at its
peak (one program measured). Not measured here.
