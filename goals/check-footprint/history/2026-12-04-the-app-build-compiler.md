---
type: History
title: The app's build compiler, bounded
description: What the compiler in the app's build holds in memory, why a CI job hung nine times on 2026-12-04, and the two flags that bound it, measured three times each on four cores and on sixty-four.
date: 2026-12-04
---

# The app's build compiler, bounded

## What was seen

On 2026-12-04 between 08:38 and 12:25 UTC, CI's job "Check, test and build (all but the two longest)" hit its
15-minute limit nine times: seven merge groups and two pushes to main. Of the 111 finished runs read at 11:50,
which held the first eight, the job passed 92 times in 0.4 to 8.5 minutes (median 4.7), and nothing ended between
8.5 and 15. Each of the nine ended exactly 20 minutes after it started, the limit plus the five minutes GitHub waits for a runner that
does not answer a cancel, and none left a log: neither the job's log nor the run's archive holds one. A test that
deadlocks leaves its log up to the hang. A runner that stops answering leaves nothing.

## What was measured

The job's own command was run on four cores of the workstation (`taskset -c 0-3`), in a systemd scope with memory
accounting, at main `d18ce411`:
`bun run beep check packages -- <the job's three filters> --summarize --continue --concurrency=2 --force` with
`VITEST_MAX_WORKERS=1`. It passed, 200 tasks in 195 s. Its anonymous memory stayed under 1.1 GiB for the first
two and a half minutes, then rose from 4.2 to 14.8 GiB in fourteen seconds and fell to 2.9 GiB eight seconds
later; the scope's `memory.peak` was 15.8 GiB. The rise is the 22 seconds of `@inventory/app#build`, which ran
beside `@inventory/app#test`.

`@inventory/app#build` alone, sampled by process each second: one process, the `tsc` of
`tsc -b && vite build && ...`, grew to 15.7 GiB of anonymous memory in eighteen seconds and ended. A GitHub runner
has 16 GiB.

The compiler is the pinned one, TypeScript 7 as patched by effect-tsgo (`tsc --version`:
`7.0.2+effect-tsgo.0.74.1`). `tsc -b` builds the app's seven referenced projects, several at once, each with
several checkers, and every checker holds its own copy of the types it resolved. `apps/inventory/package.json`'s
`build` is the only script of the repository that runs it.

## The settings tried

`tsc -b` in `apps/inventory`, nothing emitted, each setting three times, each run in its own scope; the peak is the
scope's `memory.peak`. The host's one-minute load was 8 to 16 during the four-core runs and 3 to 10 during the
others: other sessions were working.

| Cores | Setting | Peak, GiB | Wall, s |
| --- | --- | --- | --- |
| 4 | as it was | 15.2, 14.0, 13.6 | 18.1, 21.4, 18.9 |
| 4 | `--checkers 1` | 7.3, 6.5, 6.5 | 12.2, 14.5, 12.5 |
| 4 | `--checkers 2` | 9.7, 10.1, 11.0 | 11.8, 16.7, 14.2 |
| 4 | `--builders 1` | 7.7, 8.1, 7.2 | 16.5, 22.5, 15.7 |
| 4 | `--builders 1 --checkers 1` | 3.8, 3.7, 3.6 | 20.7, 23.3, 20.6 |
| 4 | `--builders 2 --checkers 1` | 4.8, 5.8, 5.0 | 16.0, 15.1, 11.7 |
| 4 | `--singleThreaded` | 3.8, 3.7, 3.6 | 26.4, 24.7, 19.5 |
| 64 | as it was | 11.2, 11.3, 12.5 | 7.2, 6.9, 7.1 |
| 64 | `--checkers 1` | 5.2, 5.7, 6.4 | 9.4, 9.4, 9.7 |
| 64 | `--checkers 2` | 9.7, 8.4, 10.1 | 7.7, 7.8, 7.7 |
| 64 | `--builders 1 --checkers 1` | 3.5, 3.6, 3.5 | 17.3, 17.1, 17.2 |
| 64 | `--builders 2 --checkers 1` | 5.1, 4.6, 4.5 | 10.5, 10.3, 10.3 |
| 64 | `--singleThreaded` | 3.6, 3.9, 3.9 | 18.4, 18.9, 18.8 |

Go's own memory limit does not bound it: with `GOMEMLIMIT` at 8, 6 and 4 GiB the peak was 10.3, 12.5 and 11.4 GiB
and the run took 30 to 45 s, one run each on four cores. The memory is live, not garbage waiting to be collected.

## What changed

The build's first command is now `tsc -b --builders 2 --checkers 1`: two projects at a time, one checker each. On
four cores it holds about a third of the memory (4.8 to 5.8 GiB against 13.6 to 15.2) and is no slower (11.7 to
16.0 s against 18.1 to 21.4). On the workstation's sixty-four it holds 4.5 to 5.1 GiB against 11.2 to 12.5 and
takes about 3 s more (10.3 to 10.5 s against 6.9 to 7.2).

It checks what it checked. With a type error planted in a screen of the app and in a command of the app's CLI,
the compiler as it was, with the two flags and with `--singleThreaded` each exited 1 and printed the same three
lines. A count of builders or checkers is a width: it enters no task's inputs but through this one script's text.

## Why now, and why fixed counts

This is part of step 4 (a thread count for the type checker), taken ahead of the rest of it. The job was hanging
on main and in the merge queue, and the same process runs in every workstation check and every push. The counts are
fixed in the script and not taken from the run's share, which step 4 may still do.

## Not shown

- That the nine jobs hung for this reason. No log of them exists. What is shown is that the job's command holds
  15.8 GiB at one moment on four cores, on a machine class with 16.
- The job on a GitHub runner after the change: its first runs are the proof, and the recorder of step 1 gives each
  job's peak once it records on CI.
- Whether `tsrs`, the checker of every package's `check`, grows the same way. Step 4 measures the tools' threads.
