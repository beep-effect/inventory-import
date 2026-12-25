---
type: History
title: "The night's walks in two jobs, and no second night of proofs"
description: "The proofs workflow no longer repeats what ci.yml's night runs, and its search and its 5,000 walks each have a runner"
---

# The night's walks in two jobs, and no second night of proofs

**The repeated job is gone.** `proofs` in `fleet-proofs-nightly.yml` ran `prove`, `verify`, `fold`, `fold:second` and
the catalog's `test` with `--force`. `ci.yml`'s night runs the same five with `--force`: the first four in its model
jobs, the last in the partition `rest-catalog-domain`, with `PROPERTY_RUNS` unset, so at the same counts. Benjamin
decided main is checked once a night, by `ci.yml`
(`explorations/ci-sharding/decisions/2026-12-24-main-is-checked-once-a-night.md`). What goes with the job is the second
chance to see a failure the runner causes, and proofs on a night when `ci.yml`'s run is cancelled.

**The walks are two jobs.** One test took a median of 258 s and at most 266 s in seven runs since the library's bump,
on one of the runner's four cores: every sequence of up to three commands, then 5,000 walks. Each is now a file and a job.

| | Every short sequence | The walks |
| --- | --- | --- |
| File | `Catalog.explore.test.ts` | `CatalogWalks.explore.test.ts` |
| Depth | 3 | 1 |
| Walks | 200, the day's seed | 5,000, the day's seed |
| A broken rule fails it | yes | yes |
| A rule never looked at, a line it could not read | yes | yes |
| Every command reached | yes | no |
| The policies left out are exactly those listed | yes | none beyond those listed |

A walk starts from an empty model and draws from the seed alone (`ModelSearch.ts`, "Past the sequences every one of
which was run"), so the depth before it changes no walk: the night takes the same 5,000. One thing is stricter. A
command that only one of the 5,000 walks reached used to count as reached; now the first half has to reach it, as
`verify` does with 200 walks.

**Timed once on GitHub**, both halves green on the same seed (20812),
[run 51699341425](https://github.com/beep-effect/inventory-import/actions/runs/51699341425) on `70de5424cb`: every short
sequence took 132 s with 92 s in the test, the walks 172 s with 126 s in the test. One reading of each is no p95. At 1.37
times, the spread measured on merge groups, the slower one would take about 236 s.
