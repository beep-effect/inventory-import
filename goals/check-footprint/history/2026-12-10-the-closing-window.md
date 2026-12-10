---
type: History
title: "check-footprint: the closing workstation window of December 10"
date: 2026-12-10
description: "The closing measurements on DankStation on December 10 UTC: warm check and one-file check:changed after step 16, uncached bun run lint, step 8 primary-clone replay, six-way contention, after-change push pair, and the retrospective baseline code pushes."
---

# The closing workstation window of December 10

Run on DankStation on 2026-12-10 from 03:53 to 06:23 UTC after Benjamin authorized running immediately
([decision](../../../explorations/ideal-architecture/decisions/2026-12-10-check-footprint-run-the-closing-window-now.md)).

- **After-change main**: `a7003601d3448231d1b81356468bbc25dffcf40d` (green push CI on `main`, including step 16's
  `b18680d568` and `LawsByFile`).
- **Isolated fixture**: built with `prepare_after.py` (`trial-code` `55cea22988dd4dbd9d535ffcb8363b9253a2a07e`,
  `trial-document` `6900b414699a78aec674c6f5b391fbcc6c0ef570`), cloned into four temporary checkouts
  `.claude/worktrees/cf-win-1..4`.
- **Retrospective pre-change main**: `a5d62123b0901251608d43e085b33f5c2e3eb378`, trial head
  `c541d9613f9f95a21205e892b2cdfb0af2c29375`, cloned into `.claude/worktrees/cf-win-r` from the pinned
  `retrospective-20261206/origin.git`.
- **Toolchain & widths**: Node 22.23.4, Bun 1.4.4, `TURBO_CONCURRENCY=4`, `VITEST_MAX_WORKERS=4` (matching the
  December 5 baseline and December 9 window; unset for the Step 4 entry-point unit).
- All five temporary checkouts (`cf-win-1..4`, `cf-win-r`) were removed at 06:22 UTC.

## Warm check and one-file `check:changed`

| Case | Label | Runs | Wall median (range) | CPU median | Peak private (max) | Host load |
| --- | --- | --- | --- | --- | --- | --- |
| Prime warm-up | `window-20261210-prime` | 1 passed | 333.8 s | 1,599 s | 9.3 GiB | 12.2 |
| Warm `bun run check` | `window-20261210-warm4` | 10 passed | **98.7 s** (93.4–119.9 s) | 525 s | 7.0 GiB (11.3 GiB) | 14.1 |
| One-file `check:changed` | `window-20261210-changed` | 10 passed | **259.9 s** (257.5–402.9 s) | 1,817 s | 10.6 GiB (12.4 GiB) | 11.6 |

Step 16 reduced `@beep/repo-cli#ledger-laws:check` from 185.3 s (December 9) to **37.4 s** in the warm run, and cut
warm `bun run check` CPU from 701 s (December 5 baseline) to **525 s** (-25%). Warm wall time (98.7 s against the
45.4 s target) and one-file `check:changed` (259.9 s against 78.0 s) are now dominated by uncached root-wide laws
outside `LedgerLaw`:

- In warm `bun run check` (408 cached, 67 uncached of 475 total): `@beep/repo-cli#configs:check` (76.4 s),
  `ledger-laws:check` (37.4 s), `logging-privacy:check` (24.6 s), `@inventory/app#doc-inputs` (11.8 s),
  `internals:check` (9.4 s), `switch:check` (8.8 s).
- In one-file `check:changed` (210 misses of 222 total): `configs:check` (77.3 s), `schema-operations:check` (30.9 s),
  `tags:check` (26.3 s), `logging-privacy:check` (26.2 s), `model-inputs:check` (24.1 s), `process-exits:check`
  (18.6 s), `identity:check` (18.6 s).

Benjamin accepted these measured numbers and closed the goal
([decision](../../../explorations/ideal-architecture/decisions/2026-12-10-check-footprint-accept-the-measured-warm-and-changed-times.md)).

## Step 4: uncached `bun run lint`

Observed in dedicated transient unit `cf-entry-lint-force.service` (`env -u VITEST_MAX_WORKERS -u TURBO_CONCURRENCY`,
100 ms sampling, `bun run lint -- --force`):

- Exit 0 across 90 samples, 25 unique task hashes, **4 peak concurrent task hashes** (matching the printed budget
  `4 tasks, 4 workers`).
- Process-list width flags observed: `--concurrency=4` (`bun`, `node`, `turbo`), `--threads=4` (`node`), and
  `RAYON_NUM_THREADS=4` (`bun`, `node`, `turbo`).

Combined with December 9's readings for `bun run test`, `bun run build`, and bare `vitest run`, all four entry points
are verified under the host's budget.

## Step 8: primary-clone cache replay

In the primary clone, `HEAD` stayed at
`f0fb0beb8279eddfed2d3894f1a5ba153f097a67` throughout:

- Run 1 (`bunx turbo run @beep/repo-cli#fallow-projects:check @beep/repo-cli#refs:check --summarize`): both replayed
  (`refs:check` hash `eab2f675b66017b0`, `fallow-projects:check` hash `79c8cc16453dd02f`, 516 ms).
- Wrote a `.ts` probe file under `.claude/worktrees/cf-win-1/step8-probe.ts`.
- Run 2: both replayed with identical hashes (`eab2f675b66017b0` and `79c8cc16453dd02f`, 512 ms). Probe removed.

## Simultaneous contention and push pair

| Case | Label | Runs | Wall median (range) | CPU median | Peak private (max) | Host load |
| --- | --- | --- | --- | --- | --- | --- |
| Contention: 4 checks | `window-20261210-contention` | 4 passed | 199.0 s (189.8–207.5 s) | 719 s | 9.8 GiB (11.9 GiB) | 23.8 |
| Contention: 2 pushes | `window-20261210-contention` | 2 passed | 498.1 s (496.8–499.3 s) | 2,185 s | 11.6 GiB (12.2 GiB) | 7.3 |
| Simultaneous code-push pair (after) | `window-20261210-pushpair` | 2 passed | **7m 10s** (429.9 s: 428.4–431.3 s) | 1,926 s | 10.7 GiB (10.9 GiB) | 8.5 |

- **Contention audit (`audit_contention.py`)**: all six runs (`mxh3hz9o-dksc8d`, `mxh3hzb6-iegz1s`, `mxh3mrha-29e9i1`,
  `mxh3mrhb-6tg71o`, `mxh3mrhb-sq456c`, `mxh3mrhd-a9y47a`) exited 0 with **189.8 s** of full six-way overlap across 7
  pressure samples (17 interval samples, max gap 30.8 s). Minimum available memory was **40.36 GiB** (above the 32 GiB
  floor), and memory PSI stayed at `avg10=0.00`, `avg60=0.08`. Swap in use started at 26.75 GiB and grew by 8,772.6 MiB
  at peak, which Benjamin accepted as passing
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-10-check-footprint-accept-the-contention-result.md)).
- **After-change push-pair audit (`audit_push.py`)**: `seriesValid: true`, `peakConcurrentPushes: 2`, one matching tree
  (`118cb0e248e5766b9a6d8d0c9b8d02e04682df3c`), median **7m 10s** (429.9 s).

## Retrospective baseline pushes

Measured on the pinned pre-change `main` (`a5d62123b0901251608d43e085b33f5c2e3eb378`, trial head
`c541d9613f9f95a21205e892b2cdfb0af2c29375`), audited by `audit_push.py`:

| Case | Label | Runs | Wall median (range) | CPU median | Peak private (max) | Host load |
| --- | --- | --- | --- | --- | --- | --- |
| Retrospective 3 serial code pushes | `window-20261210-retro-code` | 3 PASS (`seriesValid: true`, overlap 1) | **13m 56s** (836.0 s: 815.2–896.0 s) | 2,524 s | 8.1 GiB (8.7 GiB) | 7.1 |
| Retrospective 2 simultaneous code pushes | `window-20261210-retro-pair` | 2 PASS (`seriesValid: true`, overlap 2) | **15m 06s** (905.6 s: 905.6–905.6 s) | 2,614 s | 6.6 GiB (7.1 GiB) | 6.2 |

Compared against the after-change measurements, a serial code push fell from **13m 56s** to **8m 02s** (-42%), and two
simultaneous code pushes fell from **15m 06s** to **7m 10s** (-53%).

Evidence on DankStation: `~/.cache/beep/proofs/check-footprint/window-20261210/` (`progress.log`, `entry/lint-force/`,
`step8-run1.log`, `step8-run2.log`, `audit-contention.json`, `audit-pushpair.json`, `audit-retro-code.json`,
`audit-retro-pair.json`) and `~/.cache/beep/check-records/DankStation.ndjson`.
