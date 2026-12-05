---
type: History
title: The heavy tasks
description: The catalog host's nine slow files moved to test:slow where its sibling hosts keep theirs, the app's build found to type-check with a compiler the check does not run, and thirty packages type-checked in one program with a law for what the source's own program proved.
date: 2026-12-05
---

# The heavy tasks

Step 10 has three parts, all here. The third, the src-only type check, was built after Benjamin answered
[its decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md)
on 2026-12-05: one program where the options are the same, with a law. Nothing here was run: a baseline was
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

## The src-only type check

Counted from the tsconfig files at this branch's base, `extends` and options compared as written: 39 workspaces
have a `tsconfig.test.json` beside their `tsconfig.json`. In **30** the two have identical compiler options and the
first's files (`src`) are all in the second's (`src`, `test`). The audit said 28 of 40; the difference is not
explained here (the packages added since the audit was read would account for it, not checked).

The 30, whose `check` was `tsrs -p tsconfig.json && tsrs -p tsconfig.test.json` (the ontology ran the two the other
way round):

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

What changed:

1. The 30 `package.json` files: `check` is `tsrs -p tsconfig.test.json`. `tsconfig.json` stays: editors, the
   documentation extractor and the other tools read it.
2. Config-sync, which wants every project of a package in its `check`, now counts `tsconfig.json` as held by
   `tsconfig.test.json` when `coveredBy` says so (`ConfigSync.task.ts`): the same keys but `include`, `files`,
   `exclude` and `references`, compared with Effect's structural equality; every folder the first includes is in the
   second's `include`; and neither names files, exclusions or references. Where the options differ it still asks for
   both. The census above used the same rule, and all 30 pass it (read again after the edit).
3. `create-package` writes `tsrs -p tsconfig.test.json` for a package that runs on Node (its two configs are the same
   but `include`) and both for a browser or screens package. `vendor sync` writes the single program too: the three
   vendored packages are among the 30. The parity test compares script names, not their text.
4. The law, in `laws boundaries` (`Boundaries.check.ts`), over every workspace, read from the syntax tree by a
   private reader there (`readDeclarations`), so a declaration inside a test's fixture text is not one:
   - a file under `src` whose import, or `/// <reference path>`, reaches its package's `test` folder (`IntoTests`);
   - a file under `test` with a `declare global`, or with no `import` or `export` at all (`TestGlobal`), or with a
     `declare module` by name, an ambient module or an augmentation (`TestAugments`): in one program the source would
     see it;
   - an import under `src` that only a test's `declare module` pattern types, unless the source declares a pattern
     for it too (`TestPatternOnly`). Two of the 30 declare `*?raw` under `test/`
     (`packages/catalog/domain/test/raw.d.ts`, `packages/infra/test/raw.d.ts`), so without this rule a source file
     could import `"x?raw"` and type-check by the tests' declaration with no import of `test/` at all.

   Read with `grep` before the change: no source file of the 30 imports from `test/` or references it. The
   ontology's source imports `?raw` files, answered by its own `src/raw.d.ts`, not by a test's. Two test files of the CLI (`Shapes.test.ts`, `ShapeRules.test.ts`) hold
   `declare module` and `declare global` as text inside fixtures, so the law reads declarations from the parsed
   file, not by matching lines.
5. `docs/standards/new-packages.md` says so, and a comment beside the reader in the law. `TurboCache.test.ts` is unchanged: no
   task's inputs changed (`check` keeps `$TURBO_DEFAULT$`, so `tsconfig.json` is still in its hash).

Held by tests, which CI runs: `Boundaries.test.ts` (each of the four refusals, a fixture's text not read as a
declaration, a pattern the source declares too passing), `Findings.test.ts` (each refusal's words) and
`ConfigSync.test.ts` (a package with one program passing while one whose options differ is asked for
`tsrs -p tsconfig.json`). Run on the real tree before pushing: `bun run beep laws boundaries` ("OK 43 workspaces") and
`bun run beep config-sync --check` ("OK 1016 places").

A test file with no `import` or `export` is a script, and everything it declares is global in the program: the law
counts that as a `declare global` (a script whose only statements are `declare module "x"` blocks, as the two
`raw.d.ts` files are, declares nothing global). No test file of the repository is such a script today (read with
`grep`, not run).

What the law does not hold, which the source's own program did: a test's declaration the source reaches through a
type the law does not read as a declaration, such as a `declare namespace` merged into a module the source also
declares. None exists today; the law reads what each file writes, not what the checker merges.

What it saves, from the audit: 30 of 76 type-check programs, each about 2,900 files loaded and 0.5 GiB at its
peak (one program measured). Not measured here.
