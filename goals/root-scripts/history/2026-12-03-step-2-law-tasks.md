---
type: History
title: "Step 2, the move: the other 73 laws are tasks of the tooling package"
description: The 73 root tasks left the root turbo.json for the tooling package's, each beside a script there; the code that read root tasks follows; each cached law hashes the same files as before, encoded:write's outputs replay from outside the package, and every tier runs the same 75 laws.
from: goals/root-scripts
---

# Step 2, 2026-12-03

## What moved

Every `//#` task of the root `turbo.json` (73: the plan said 74, counting before step 1 took `throw:check` beside
`words:check`) is now a task of `packages/tooling/tool/cli/turbo.json`, with its comment, and has a script line in
that package's `package.json` (`bun src/bin.main.ts <command>`, the root line's command). The root `turbo.json`
declares no `//#` task. The root's script lines stay: the names leave the root in step 8.

Each input is the root task's, written from the root (`$TURBO_ROOT$/…`, `!$TURBO_ROOT$/…`), with `src/**` for the
CLI's own source. Three things turbo does differently for a package task, each handled:

- Turbo adds a package's own `package.json` and `turbo.json` to each of its tasks, where a root task had the root's.
  Each cached law therefore names `$TURBO_ROOT$/package.json` and `$TURBO_ROOT$/turbo.json` too. `patches:installed`
  names the root `package.json` as well, because its comment explains that an edit to `patchedDependencies` must
  run every task again.
- A root task with no inputs hashed every file git would commit. A glob from the root does not read `.gitignore`, so
  `conflict-markers:check`, `keys:check` and `format:check` (whose `$TURBO_DEFAULT$` was the same set) list every
  file under the root and leave out by name what `.gitignore` leaves out.
- `encoded:write`'s outputs are written from the root (`$TURBO_ROOT$/{apps,packages}/**/test/Encoded.types.test.ts`).

`dependsOn` follows: the every-package tasks, `packages/catalog/domain`, `packages/usage/domain` and
`packages/patches` wait for `@beep/repo-cli#patches:installed`, and `build`, `check` and `test` wait for
`@beep/repo-cli#encoded:write`. Inside the tooling package, `transit` and `patches:installed` are its own.

The code follows:

- `lawsOf`, `lawPackage` and `lawPackageDir` are in `Turbo.schema.ts`. `rootLaws()` reads the laws through them.
- The `tasks` rule of `config-sync` checks that every law of the tooling package has a script in that package's
  `package.json`, as it checks root tasks against the root's.
- `patches check` takes `installedTask` as `@beep/repo-cli#patches:installed`. It reads a bare name that a package's
  own `turbo.json` declares, and the root does not, as that package's task. That is how turbo reads it, and
  `configs:check` and `deprecated:check` wait for `patches:installed` that way.
- `check profile` skips the inputs of the tooling package's laws as it skipped the root's: a law runs on every change.
  Without the skip, a document a law reads (`imports:check` reads `docs/**/*.md`) counted as the CLI's code, and a
  change to documents alone ran every job. A test in `CheckProfile.test.ts` holds this; with the skip taken out,
  three of its tests fail.
- `registry-order` also holds the tooling package's scripts and tasks in name order, with a test, because lanes now
  add their laws there. `test` and `test:slow` moved to where their names sort.
- `CreatePackageParity.test.ts` names the laws' script lines by a rule (every law of the tooling `turbo.json`), and
  no longer one by one.
- `CreatePackage.data.ts` writes `@beep/repo-cli#patches:installed` into a new package's `turbo.json`.
- CI's ledger step names `@beep/repo-cli#<law>`. The nightly's slow mutant runs `bun run beep patches installed`.
- The words that said "root task" for a law now say "law": the commands page's table of laws, the `docs check`
  sentences, `CheckTier.schema.ts`, `docs/laws.md`, `docs/sync-commands.md`, `docs/architecture.md` and
  `docs/standards/commands-only.md`. `docs/commands.md` is regenerated.

## The inputs, before and after

`turbo run <the 75 laws> --dry=json` lists each task's input files. I ran it before the move (73 root tasks and the
two step-1 laws) and after it (75 tooling tasks), with each path written from the root:

- Every replayed law hashes every file it hashed before. The only additions are the tooling package's own
  `package.json` and `turbo.json`, which turbo adds to each of the package's tasks.
- One exception. In `conflict-markers:check`, `keys:check` and `format:check`, the 240 symlinks under `.claude/skills`
  and `.codex/skills` are no longer inputs: a glob does not list a link to a folder. The folders they point at are
  under `.agents/skills`, and those are inputs. So only a link's change of target would be missed.
- `dependsOn` and `cache` are the same for every law.
- The uncached laws (`cache: false`) are never replayed, so their inputs decide nothing. They keep the inputs they
  named.

`@beep/repo-cli#encoded:write` was run, then one file it writes was removed (`apps/inventory/test/Encoded.types.test.ts`)
and the task was run again. Turbo said `1 cached, 1 total` and the file was back. A package task's outputs from
outside the package are stored and replayed.

## The law names, before and after

The 75 laws of the dry run before the move, against each tier's dry run after it (`check run --tier <t> --
--dry=json`, the `@beep/repo-cli#` tasks): `loop`, `ci` and `full` each run all 75, and none is missing. The other
`@beep/repo-cli#` names in those runs are the CLI's own package tasks (`check`, `lint`, `test`, `transit`, and in
`full` the rest of its tier).

## Checked and not checked

Checked: the CLI's type-check (both projects); the tests of `CheckPackages`, `ConfigSync`, `Patches`, `CommandsPage`,
`RegistryOrder`, `CreatePackageParity`, `CheckProfile`, `TurboCache`, `Turbo` and `CreatePackage`; through turbo on
the tree: `config-sync:check`, `patches:check`, `docs:check`, `registry-order:check`, `scripts:check`,
`model-inputs:check` and `patches:installed`, each passing; `bun run check:changed` before the commit.

Not checked: CI's run of this branch (the pull request runs it); the nightly workflow's changed line, which runs only
at night.
