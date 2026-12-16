---
type: History
title: "check-footprint: the workstation window of December 9"
date: 2026-12-09
description: The measurements taken on DankStation from 07:00 to 10:00 UTC on December 9, what met the acceptance lines, what missed and what is owed.
---

# The workstation window of December 9

Taken on DankStation from 07:04 to 09:33 UTC, against main `002f1cacc` (the newest main whose CI had passed when
the window opened), in four clones of the isolated fixture that `prepare_after.py` built: trial-code `c86f670a9`,
trial-document `a9fe82d17`. Node 22.23.4, bun 1.4.4, `TURBO_CONCURRENCY=4` and `VITEST_MAX_WORKERS=4` as in the
baseline. At 07:18 Benjamin restated that the workstation runs one heavy command at a time, and let the window
finish on that rule.

The host was not quiet. Other owners ran a btrfs balance, `nix store gc`, a sweep of the home folder and two turbo
runs. The one-minute load at a run's start was 5 to 26, swap in use 9.5 to 15.2 GiB before and throughout, and
available memory never under 57 GiB (89.9 GiB the least at any check or push start; memory pressure avg10 at most
1.05).

## Results

| Case | Runs | Median (range) | Target | Replayed |
| --- | --- | --- | --- | --- |
| Warm `bun run check` | 10, all passed | 198.5 s (188.9–206.4) | 45.4 s | 369 of 369 cacheable |
| One-file `check:changed` | 10, all passed | 261.6 s (216.8–409.6) | 78.0 s | |
| Push of a code change | 3 serial, all PASS | 8m02s (480.7–520.7 s) | 15 min | 247 of 443 |
| Push of a document | 3 serial, all PASS | 4m01s (239.2–246.5 s) | 5 min, against 12m9s | 360 of 437 |

The push series were checked by `audit_push.py`: one tree, three PASS lines, every step present, no overlap.

The warm check is slower than the baseline's 90.9 s. Its time is one uncached task, `@beep/repo-cli:ledger-laws:check`,
which since step 9 runs its 46 laws one after another in one process: 185 s of a 3m12s run, `dual:check` alone
36 s. A one-file `check:changed` waits on the same task. [Step 16](../PLAN.md) takes it on
([decided](../../../explorations/ideal-architecture/decisions/2026-12-09-check-footprint-the-warm-check-gets-a-step-for-the-one-process-laws.md)).

## The entry points

Each in its own transient unit with the default widths, sampled every 100 ms:

- `bun run test`: passed in 7m22s; at most 4 tasks at once and 4 Vitest workers in each; 17 workers in all in 3 of
  4,347 samples, while one ending process still had a worker alive.
- `bun run lint`: passed in 2.9 s from the cache, so oxlint's threads were not seen.
- `bun run build`: passed in 2m26s, one task at a time.
- A bare `vitest run` in `packages/drivers/agent-record-ingest`: 2 workers, under the default cap of 4.

## Owed

- Four checks and two pushes at once, and the pairs of pushes at once before and after: skipped under the
  one-at-a-time rule.
- The three retrospective code pushes: 35 minutes were left when they came up, against about 95 needed.
- Step 8's replay in the primary clone: inconclusive; another owner moved its HEAD at 09:23.
- Lint's thread count: its run was a replay.

They run on December 11 from 1 to 4 a.m. Central
([decided](../../../explorations/ideal-architecture/decisions/2026-12-09-check-footprint-the-next-window-is-december-11.md)),
with the warm check measured again once step 16 has merged.

Evidence on DankStation: `~/.cache/beep/proofs/check-footprint/window-20261209/` (`SUMMARY.md`, the series' logs, the
audits' JSON, `entry/`), and the run records in `~/.cache/beep/check-records/DankStation.ndjson`.
