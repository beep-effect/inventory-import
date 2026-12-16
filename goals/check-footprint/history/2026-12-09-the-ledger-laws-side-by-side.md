---
type: History
title: "Step 16: the ledger laws side by side"
description: ledger-laws:check side by side on one thread took as long as one after another, so its laws now run on worker threads of its one process, as many as the task's share, each thread reading the tree once; wall time, CPU and peak memory on the worker, and the output unchanged but for the times.
date: 2026-12-09
---

# Step 16, the ledger laws side by side

On DankStation on 2026-12-09, a warm `bun run check` took a median of 198.5 s, against a target of 45.4 s. Every
cacheable task replayed; the time was the one uncached task, `@beep/repo-cli:ledger-laws:check` (built in
[step 9](2026-12-05-step-9-two-exceptions.md)), which ran its laws one after another: 185 s summed over its laws,
`dual:check` alone 36 s.

The numbers here were taken on the worker, tbk-worker (12 CPUs, 47 GiB), at main `057db66dd` with this change merged
in (#1453's `0171f2577` included). There `LedgerLaw` holds 25 laws, against step 9's first 46, and `dual:check` is
not among them, so these numbers do not compare with DankStation's 185 s law for law; they compare with each other.

## What was tried first: side by side on one thread

`ledger-laws:check` ran its laws through `Effect.forEach` with a bounded `concurrency` (`sideBySide`), in one process
over one reading of the tree. It gained nothing:

| Run | Load at start | Wall | User CPU | System CPU | CPU share | Peak RSS |
| --- | --- | --- | --- | --- | --- | --- |
| One after another (width 1) | 12.7 | 491 s (8:11) | 435.6 s | 21.9 s | 93 % | 502 MiB |
| Side by side, width 4, one thread | 16.7 | 531 s (8:51) | 430.1 s | 21.1 s | 84 % | 527 MiB |

The CPU time is the same, and it is the one JavaScript thread's: only a law's waits (a file, git, oxlint) overlap,
and its parsing does not. So, as [the decision of the day](../../../explorations/ideal-architecture/decisions/2026-12-09-check-footprint-the-laws-move-to-worker-threads-if-one-thread-is-not-enough.md)
says, the laws moved to worker threads.

## What changed: worker threads

- **The width** (`lawWidth`) is the workers the runner gives each task as `RAYON_NUM_THREADS` (`threadEnvOf` in
  `CheckRunner.task.ts`, the run's test-worker share, which the task's `passThroughEnv` lets through), else four;
  never below one or above the number of laws. On this host's budget a check gives three.
- **The threads**: `ledgerLawsOnThreads` (`CheckLedgerLaws.task.ts`) starts that many `node:worker_threads` Workers
  through Effect's RPC worker pool (`RpcClient.layerProtocolWorker`, `@effect/platform-node`'s `NodeWorker`), one law
  at a time on each. Each thread (`LedgerLaws.main.ts`) is given what `bun run beep laws` is given (`TurboCache`,
  `HostBudget`, Bun's services) over its own `readOnce`, so each thread reads git's listing and each file it needs
  once: one reading per thread, as the decision amends step 9's one reading of the tree.
- **The call** is one RPC (`LedgerLawRpcs`, `RunLaw { law }`), answered by a `LawRun`: the outcome, the time on its
  thread, and every line the law printed, held in order (`heldLawRun`).
- **The output**: `sideBySide` still prints each law's lines whole, in the laws' order, as soon as it and every law
  before it are done, then its verdict under its own name, then the run's last line. A thread that could not answer
  is said as the entry says it, and the law failed. Never cached; exits 1 when any law fails.

Safe to run together: no law module keeps mutable state of its own; each parses its files itself (`createSourceFile`,
no shared program); each thread has its own module graph and cache; the laws print only through `Console`, held per
law.

Held by `test/CheckLedgerLaws.test.ts`: the width's bounds; no more than the width at once; and each law's lines
printed whole, in the laws' order, when they end out of order (five fake laws, width two, gated to end b, c, a, e, d).

## Measured on the worker

`/usr/bin/time -v bun run beep check ledger-laws` from the worktree's root, one at a time, with no
`RAYON_NUM_THREADS` given (width 4). The host was shared with other sessions; each line is one sample.

| Run | Load at start | Wall | User CPU | System CPU | CPU share | Peak RSS | Laws |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Before, one after another (morning, `78d628654`) | 43 | 638 s (10:38) | 454.6 s | 23.0 s | 74 % | 469 MiB | 25 passed |
| Before, one after another (width 1, this main) | 12.7 | 491 s (8:11) | 435.6 s | 21.9 s | 93 % | 502 MiB | 23 passed, 2 refused this change's first draft |
| After, four worker threads | 28.4 | 270 s (4:30) | 497.1 s | 31.3 s | 195 % | 1,740 MiB | 25 passed |

The wall time fell from 491 s to 270 s on a host more than twice as loaded, about 1.8 times faster. It did not reach
the longest single law: the four threads got 1.95 cores between them, not four, at a load of 28 on 12 CPUs, and
`provenance:check` alone took 125 s of thread time. On an idle host the expected floor is the longest law, about 80 s
in the width-1 run. The work itself grew by about a seventh (497 s against 436 s of user CPU), the price of each thread
loading the CLI and reading its own files.

Peak memory rose from 502 MiB to 1,740 MiB, about 310 MiB a thread beyond the first: within the 3 GiB that
`memoryBudget.perTask` gives one turbo task.

Each law's time in the run with threads (time on its thread, which includes waiting for a core):

```text
assertions:check passed in 80.2 s
atom-builds:check passed in 24.5 s
atom-names:check passed in 4.6 s
block-files:check passed in 28.5 s
comment-paths:check passed in 59.6 s
component-names:check passed in 3.3 s
defaults:check passed in 35.1 s
diagnostics:check passed in 2.8 s
event-props:check passed in 11.2 s
fast-refresh:check passed in 1.0 s
literal-aliases:check passed in 54.0 s
module-folders:check passed in 1.3 s
option-identity:check passed in 50.9 s
or-die:check passed in 41.0 s
pattern-keys:check passed in 1.5 s
props-types:check passed in 4.0 s
provenance:check passed in 125.2 s
readonly:check passed in 79.4 s
test-asserts:check passed in 53.9 s
test-bodies:check passed in 47.6 s
unchecked:check passed in 33.2 s
unions:check passed in 31.9 s
unrun-examples:check passed in 67.5 s
waits:check passed in 47.8 s
words:check passed in 6.6 s
ledger-laws:check OK  the 25 laws that compare their ledger with main passed, in one process
```

## The output, compared

The width-1 run and the run with threads, with the timing lines taken out, print the same lines in the same order but
for three: in the width-1 run `or-die:check` and `waits:check` refused two lines of this change's first draft (an
`Effect.orDie` on the pool's start, and an `Effect.sleep` in the test), which were fixed before the run with threads,
where both passed. Each law's lines stayed together under its name in both.

## Not verified

- An idle host. Every run here shared the worker with other sessions (load 12 to 43); the floor of about the longest
  law is not shown.
- A whole warm `bun run check` on the workstation, the number the target is about, which the decision measures there
  on December 11.
- The task inside turbo with a share of three (`RAYON_NUM_THREADS=3` from the runner): measured here only at the
  default four, by the command alone.
