---
type: History
title: The entry points, bounded
description: A bare vitest run takes the host budget's workers, else four, and the root's test, lint and build go through the check's runner; the tools' thread counts wait to be measured.
date: 2026-12-04
---

# The entry points, bounded

The first work of this step is [the app's build compiler](2026-12-04-the-app-build-compiler.md): what the compiler in
the app's build holds in memory and the two flags that bound it. This file is the rest of step 4's first two parts.

## What was seen

A check on the workstation shares the host through the check's runner: it reads the host budget file, counts the
other check runs and divides. Three ways into a check still went round the runner and started as wide as the machine:

- a bare `vitest run` in a package, which Vitest sizes at a worker for every CPU but one: 47 to 63 workers on the
  64-CPU workstation ([audit](../AUDIT.md));
- the root's `bun run test`, `bun run lint` and `bun run build`, each a plain `turbo run`: turbo's own ten tasks at
  once, and each test run a worker a core.

On 2026-12-03 and 2026-12-04 the workstation ran out of memory with many agents checking at once.

## What changed for a bare test run

`vitest.shared.ts` gives `limits` and `slowLimits` a `maxWorkers`, so every project of a run, fast and slow, takes the
same count (Vitest refuses a run whose projects in one group differ in it). The count is Benjamin's answer of
2026-12-04, "Budget file, else 4" (the decision
`2026-12-04-check-footprint-how-many-workers-a-bare-vitest-starts` of the ideal-architecture exploration, on `main`):

| The run | Workers before | Workers after |
| --- | --- | --- |
| A bare `vitest run` on the workstation, with its budget file (`vitest_max_workers` 4) | 47 to 63 | 4 |
| The same with no budget file, on 64 CPUs | 63 | 4 |
| The same on 4 CPUs, or on 2 | 3, or 1 | 3, or 1 (4 capped at the CPUs less one) |
| With `VITEST_MAX_WORKERS=<n>`, or `--maxWorkers=<n>` | n | n |
| On GitHub's runner (`GITHUB_ACTIONS`) | Vitest's own | Vitest's own |
| Started by the check's runner, which always sets `VITEST_MAX_WORKERS` | the runner's | the runner's |

The budget file is the one `BEEP_HOST_BUDGET` names when that is an absolute path, else the one under `$HOME`, the rule
the runner's own reading follows, so a step of the pre-push hook, which runs with the clone's own `HOME`, finds the
real file. The file is read only when neither `GITHUB_ACTIONS` nor `VITEST_MAX_WORKERS` is set. A file that is missing,
cannot be read or is not a `fleet-host-budget/v1` budget gives the fallback of 4, never an error: a config that threw
would fail every test run of every package. `vitest.shared.ts` is loaded before any workspace package is built, so it
reads the fields it needs with `effect` alone, in a schema of its own (`BudgetWorkers`). That schema requires the same
two widths as the runner's `HostBudgetFile` (`turbo_concurrency` and `vitest_max_workers`, each at least 1), and a test
of the CLI decodes a good file and five bad ones with both, so a bare run and the runner take or refuse each file alike.
A bare run in watch mode (`vitest` with no `run`) takes the same default: on a host of 4 to 7 CPUs with no budget file
that is one worker more than Vitest's own watch default of half the CPUs; everywhere else it is the same or fewer.

Every workspace's Vitest config takes the shared limits by name, or, as `apps/inventory/vitest.slow.config.ts` does,
merges a base that does; a test of the CLI walks them. The scratchpad's config imports nothing from the workspaces: it
keeps its own lockfile, and its comment names `vitest.shared.ts` only to say its limits are written out from it. It
gets no default here (below).

## What changed for the root's test, lint and build

`bun run test`, `bun run lint` and `bun run build` keep their names and call three new commands of the check's runner,
`bun run beep check tests`, `check lint` and `check build`. Each gives turbo the tasks its line gave it, so nothing is
checked less: `test prove verify test:slow test:live`; `lint @beep/repo-cli#cycles:check`; `build`. Through the runner
each now:

- takes the host's widths: on the workstation's budget file, turbo 4 tasks at once with 4 workers per test run where it
  was ten with a worker a core, and a part of that when other check runs share the host;
- is counted among the host's check runs while it goes, so a check beside it narrows too;
- runs with `--continue --summarize`: a failing task no longer stops the rest; every task runs and the failures are
  named at the end with their logs (the commands' help says so, and `docs/commands.md` carries it);
- is recorded by step 1's recorder under a subject of its own, `Root` (`check history --kind Root`; the table says
  `check tests`, `check lint`, `check build`). The record stays `v: 1` and no key became required: a record written
  before still decodes;
- reads the remote cache's token as every runner command does: where `TURBO_TOKEN` is an `op://` reference, it is read
  through 1Password before turbo starts, and the command stops with "Could not read the cache token" if that read
  fails. The plain `turbo run` was handed the reference as it was written, so its remote cache failed quietly and the
  tasks ran. With `TURBO_TOKEN` unset or a plain value, nothing is read.

`bun run test -- --filter=<package>` still hands turbo its flags. No workflow calls the root's `test`, `lint` or
`build`: CI calls `bun run beep check packages` and `check laws` with its own `--concurrency` and
`VITEST_MAX_WORKERS`, and its direct `bunx turbo` steps run on GitHub's runner, where `vitest.shared.ts` gives nothing.
CI's widths are unchanged, and no workflow file changed.

## Left out

- **Part 3, the tools' thread counts** (`RAYON_NUM_THREADS` for tsrs and tsrs-lint, `--threads` for oxlint). Each
  change to a `turbo.json` `env`, `globalEnv` or `passThroughEnv` list moves every task's hash and makes every cache
  cold once. It waits until the thread counts can be measured on the host, and lands with step 2's process mark, so the
  caches go cold only once.
- The scratchpad's own config: it imports nothing from the workspaces, so it keeps Vitest's default.
- Memory, waiting and a floor (step 5), the caches (steps 6 to 9), and the 40 package `lint` lines.

## What was checked, and what was not

Nothing ran on the workstation: its compute was held back for the agents already on it. No test, type check, law or
command of this change ran here; CI is the check. Every changed line was read against the types it uses and the
installed source: Vitest applies `VITEST_MAX_WORKERS` and `--maxWorkers` after the config in every project, and `effect`
4.2.0's `Config`, `Schema.Opaque`, `Schema.fromJsonString`, `Schema.decodeOption` and the platform's
`NodeFileSystem.layer` and `NodePath.layer` are as used. `docs/commands.md` was regenerated with
`bun run beep docs commands --write`. Not verified: the worker count of a bare run and of `bun run test` in the process
list, and the hash change the edit of `vitest.shared.ts` makes once to `test`, `test:slow` and `fold` (it is one of
their inputs); both are for the host once it has room.

The tests CI runs for this: `VitestShared.test.ts` (the default, the same count in every project, the census of the
configs, the budget file read alike), `CheckRoot.test.ts` (the root's lines and the tasks each gives turbo),
`CheckRecorder.test.ts` (the three commands hand turbo those tasks through the runner and record as `Root`),
`CheckHistory.test.ts` (the table and the kind filter tell them apart), `CheckRecord.property.test.ts` (`RootRun`
generates only valid values) and `TurboCache.test.ts` (the Vitest configs the census reads are inputs of the CLI's
test task).
