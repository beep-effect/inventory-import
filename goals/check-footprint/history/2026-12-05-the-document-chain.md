---
type: History
title: The document chain in fewer processes
description: Step 8. The seven documentation laws of a package in one start of the CLI, `docs model` loaded without the whole command tree, and the worktrees' folders out of every law's root-wide inputs; each counted or hashed with turbo's dry run, before and after.
date: 2026-12-05
---

# The document chain in fewer processes

No check, test or law was run for this step: a baseline was being measured on the workstation. Everything below
comes from turbo's dry run (`--dry=json`, which starts no task) and from a few starts of the CLI's help. CI is the
check.

## How many starts of the CLI a cold run makes

Counted from one dry run of what `bun run check` gives turbo: the loop tier's package tasks and every law, as
`rootLaws()` reads them from the two `turbo.json`:

    turbo run check lint test prove <the 91 laws> --dry=json

A start of the CLI is a task whose command runs `beep-cli` or the CLI's `bin.main.ts`.

| | tasks | with a command | starts of the CLI |
| --- | --- | --- | --- |
| main, before | 814 | 684 | 558 |
| this branch | 520 | 432 | 306 |

The 252 fewer are the seven `laws doc-* --local` starts of each of 42 packages (294), now one `laws doc-findings`
start each (42). What is left of the document chain per package: `doc-inputs` and `docs:model` (85 starts of
`docs model`, now loaded alone; see below), `encoded:write` and `examples:write` (43 each).

## (a) Seven laws, one start

Each package's `doc-findings`, which had no command and only gathered the seven, now runs
`beep-cli laws doc-findings` (`documentationFindings` in `DocLaw.task.ts`). It reads the package's model once and,
for each of the seven laws in turn, writes the same `.data/docs/<law>.json` that `laws <law> --local` wrote and prints
`<law>: extracted N places`. A law that cannot extract prints `<law>: <why>` on standard error, the others still run,
and the run fails. The seven package scripts and the seven turbo tasks are gone; `laws <law> --local` still works by
hand, and `laws <law>` (the workspace form) now runs `turbo run doc-findings` before comparing its one ledger.
`doc-ledgers:check` still waits for every package's `doc-findings`, as before. Nothing is checked less: the same
seven extractions run, and the ledgers are compared by the same uncached task.

What the task is keyed on. A dry run gives `doc-findings` (and gave each of the seven) no hash, because it waits on
`docs:model`, whose input is a file written during the run (`mode: jit`). So the key is compared from what turbo
builds it from, the input files and the tasks waited on, between main's dry run and this branch's:

- In all 42 packages, the new task's input files are the union of the seven's (the package's `package.json` and the
  global inputs), and the tasks it waits for are the union of theirs: the package's own `docs:model` and every
  package's, which only `doc-links:check` waited for before (42 dependencies in `@inventory/kernel`, none added, none
  missing).
- An edit to `packages/kernel/package.json` changes the `package.json` input hash of the kernel's `doc-findings`
  (`d6db14da…` to `2e85964c…`), as it changed each of the seven's on main (`c94da5ff…` to `46761a9e…`).
- Its outputs are the seven files. `TurboCache.test.ts` holds the dependencies, the inputs, the seven outputs and
  that no task of one law is left. `CheckPackages.test.ts` holds that every package with a model has the script;
  `ConfigSync.test.ts` that config-sync writes it, and the dependencies now on `doc-findings`.

## (b) `docs model` alone

`docs model` moved into a file of its own (`DocsModel.command.ts`), which the `docs` group still lists. A call whose
words are `docs model ...` loads that one command under a `docs` of its own, with the repository
(`Groups.command.ts`); every other `docs` call loads the whole tree as before, because `docs check`, `docs commands`
and `docs map` read every command. `Groups.test.ts` holds that the command loaded alone is the very one the whole
tree lists; `Startup.test.ts` holds its start to the laws' budget.

Measured, three starts each, under the baseline's load (so a reading, not a number for the audit):

| | CPU a start |
| --- | --- |
| `docs model --help`, alone | 0.34 to 0.36 s |
| `docs --help`, the whole tree | 0.52 to 0.55 s |
| `laws --help` | 0.23 s |

What is left above a law is the model's own imports (the extractor and ts-morph), loaded even for `--help`. Not
measured: the CPU of a real `docs model --package .` start, which also does the work.

Left out: `docs examples --write --package .`, each package's `examples:write`, still loads the whole tree (43
starts a cold run). The same move would serve it; it is outside this step's row.

## (c) The worktrees out of the root-wide inputs

Sixteen tasks of the CLI's `turbo.json` had an input that goes down from the root (`$TURBO_ROOT$/**...`) without
`!$TURBO_ROOT$/.claude/worktrees/**`, which the other laws already carry: `atom-builds`, `atom-names`, `block-files`,
`component-names`, `cycles`, `deprecated`, `event-props`, `fallow-projects`, `module-folders`, `or-die`,
`pattern-keys`, `props-types`, `refs`, `unchecked`, `unions` and `waits`. Each now has it (`deprecated` already left
out all of `.claude` and has the line too, so one test holds every task). The root's `turbo.json` has no such input.
No other nested checkout sits in the primary clone: a search for `.git` below it, past `node_modules` and the
worktrees, found only its own.

The experiment. A probe of the files a checkout holds (a `package.json` at its root and in a package, `.ts`, `.tsx`,
`.atoms.ts` and `.mjs` sources, a `tsconfig.json`, a ledger, a decision, a `turbo.json`, a `.gitignore`, a
`README.md`) written under `.claude/worktrees/x/`, then removed:

| | tasks whose hash the probe changed |
| --- | --- |
| main's `turbo.json` files | 4: `atom-builds:check` (`418cc0a7…` to `33ecb3c6…`), `event-props:check`, and the two cached laws `fallow-projects:check` (`332c467d…` to `3d228c49…`) and `refs:check` (`0d95fc5c…` to `36113ecb…`) |
| this branch | none of 520 (`fallow-projects:check` stays `cb71d21f…`, `refs:check` `6e0e4ef9…`, `cycles:check` `ab2d0a01…`) |

And the other way, on this branch: a line added to `packages/kernel/src/AccessError.errors.ts` changes
`atom-builds`, `cycles` (`ab2d0a01…` to `3c1f3ddf…`), `deprecated`, `event-props` and `refs` (`6e0e4ef9…` to
`04be99fe…`), as on main; a line added to `packages/kernel/tsconfig.json` changes `fallow-projects:check`
(`cb71d21f…` to `fcfa40f8…`). Every probe edit was reverted. `TurboCache.test.ts` holds that every task whose inputs
go down from the root carries the exclusion.

The commands, from the worktree's root, each against the laws list `rootLaws()` gives:

    turbo run check lint test prove <laws> --dry=json > after.json
    # write the probe under .claude/worktrees/x/, then
    turbo run check lint test prove <laws> --dry=json > after-probe.json
    # the same two with main's turbo.json and packages/tooling/tool/cli/turbo.json put back, then this branch's again

The audit's count of 14 laws and its claim that the two cached laws never replay in the primary clone were not
re-measured there: this experiment ran in a worktree, with the probe standing in for the primary clone's 91
worktrees. Whether the two now replay in the primary clone is for the measure-again step.

## Not verified here

- That CI passes: no test, law or type check was run on the workstation.
- The time and CPU a check saves. Once the baseline is recorded, on this branch:
  `bun run beep check baseline warm` and `bun run beep check baseline push-document`, beside the baseline's same
  cases; for the document chain alone, `turbo run doc-findings --force` here against
  `turbo run doc-annotation-leads:check doc-blocks:check doc-categories:check doc-layout:check doc-links:check doc-overloads:check doc-tags:check --force`
  on main, each after a `turbo run docs:model`.
- That the primary clone's `fallow-projects:check` and `refs:check` replay: run `bun run check` twice there with a
  worktree changed in between, and read the two tasks' cache status in the second run's summary.

## What ran on main before and after the merge

The documentation-laws jobs on the first parent of #1137 (`616796fd9`) and its merge (`513cd3bdb`) both passed.
Both forced the tasks to run. The logs identify the package, the command line, and the number of places each law
extracted. The 42 packages each reported all seven laws. Comparing by package and law, **all 294 counts matched**.

| Documentation-laws job | Package extraction commands started | Successful Turbo tasks | Replayed tasks | Turbo wall time |
| --- | ---: | ---: | ---: | ---: |
| [First parent](https://github.com/beep-effect/inventory-import/actions/runs/47483077506/job/145558321653) | 294 | 381 | 0 | 6m 52.344s |
| [Merged change](https://github.com/beep-effect/inventory-import/actions/runs/47483795344/job/145560617396) | 42 | 129 | 0 | 5m 12.167s |

This pair shows 252 fewer CLI starts for extraction and 100.177 seconds less wall time in the documentation job's
Turbo run. The logs report counts rather than the contents of the findings, and each revision has one timing on a
different hosted runner. The workstation timing and the primary checkout's cache replay remain separate measurements.
