---
type: History
title: The entry points, bounded
description: A bare vitest run starts four workers, and the root's test, lint and build go through the check's runner; the tools' thread counts wait to be measured.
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
same count (Vitest refuses a run whose projects in one group differ in it). The count is 4, capped at the CPUs less
one (Benjamin's answer of 2026-12-04, "Always 4, no file read":
[the decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-a-bare-vitest-run-starts-four-workers.md)):

| The run | Workers before | Workers after |
| --- | --- | --- |
| A bare `vitest run` on the 64-CPU workstation | 47 to 63 | 4 |
| The same on 4 CPUs, or on 2 | 3, or 1 | 3, or 1 (4 capped at the CPUs less one) |
| With `VITEST_MAX_WORKERS=<n>`, or `--maxWorkers=<n>` | n | n |
| On GitHub's runner (`GITHUB_ACTIONS`) | Vitest's own | Vitest's own |
| Started by the check's runner, which always sets `VITEST_MAX_WORKERS` | the runner's | the runner's |

The first build of this read the host budget file's `vitest_max_workers` and fell back to 4, as Benjamin had first
answered ("Budget file, else 4"). Hosted CI refused it: the read needed an `await` at the top of `vitest.shared.ts`,
which the promise law allows nowhere, and the only synchronous read is `node:fs`, which the Effect diagnostics refuse.
Asked again with that known, he chose the plain 4. The budget file's count is 4 today, so a bare run on the
workstation starts the same workers either way; a later change to `vitest_max_workers` in the file does not reach a
bare run, and `VITEST_MAX_WORKERS=<n>` is the way to give one another count. Turned down: a Vite plugin hook that
reads the file as an Effect run as a Promise, with `vitest.shared.ts` among the promise law's entry points and a
`plugins` line in all 44 workspace configs; and `node:fs` under an exception to the diagnostics.

A bare run in watch mode (`vitest` with no `run`) takes the same default: on a host of 4 to 7 CPUs that is one worker
more than Vitest's own watch default of half the CPUs; everywhere else it is the same or fewer.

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
4.2.0's `Config` is as used. `docs/commands.md` was regenerated with
`bun run beep docs commands --write`. Not verified: the worker count of a bare run and of `bun run test` in the process
list, and the hash change the edit of `vitest.shared.ts` makes once to `test`, `test:slow` and `fold` (it is one of
their inputs); both are for the host once it has room.

The tests CI runs for this: `VitestShared.test.ts` (the default, the same count in every project, the census of the
configs), `CheckRoot.test.ts` (the root's lines and the tasks each gives turbo),
`CheckRecorder.test.ts` (the three commands hand turbo those tasks through the runner and record as `Root`),
`CheckHistory.test.ts` (the table and the kind filter tell them apart), `CheckRecord.property.test.ts` (`RootRun`
generates only valid values) and `TurboCache.test.ts` (the Vitest configs the census reads are inputs of the CLI's
test task).

## Compiler and linter pools

The original workstation recorder saw one tsrs process with 169 threads and one Node oxlint process with 140. A four-core GitHub runner at `742e49ecc` ran each workload three times at each width in alternating order. The table gives the range of peak threads in the named process, with median wall time and CPU seconds for the whole invocation. Typed lint read the same kernel files and produced identical diagnostics in all nine runs. All 27 commands exited zero. [Hosted measurements and JSON](https://github.com/beep-effect/inventory-import/actions/runs/47526424619)

| Workload and observed process | Default threads / wall / CPU (s) | Width 1 | Width 2 |
| --- | --- | --- | --- |
| Kernel type-check, tsrs | 10 / 0.209 / 0.432 | 7 / 0.232 / 0.402 | 8 / 0.211 / 0.428 |
| CLI workspace lint, Node oxlint | 17 / 0.124 / 0.238 | 14 / 0.201 / 0.186 | 15 / 0.145 / 0.214 |
| Typed kernel lint, tsrs under oxlint | 11 / 0.205 / 0.328 | 4 / 0.258 / 0.237 | 7 / 0.231 / 0.277 |

The workstation check runner passes each compiler task the same per-task worker share it assigns to Vitest. A smaller user-supplied Rayon pool wins. Turbo passes that setting to compiler tasks and the CLI laws which launch oxlint. The CLI supplies oxlint's explicit thread flag for those laws. Node and the compiler also start runtime threads, so the observed process thread counts exceed the worker setting. The four workstation entry points still need their process-list readings.
