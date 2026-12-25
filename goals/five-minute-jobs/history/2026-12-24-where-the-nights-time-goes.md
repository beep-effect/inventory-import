---
type: History
title: "Where the nights' time goes"
description: "The nightly jobs over five minutes before any change to them, what fills each, what would bring each under the ceiling, and the ideas a second reading refuted."
---

# Where the nights' time goes

Read from the logs of the scheduled runs of 16 to 24 December 2026, all before #2364 landed. Three readers took the
jobs and three others tried to refute what they proposed. Figures are seconds of a whole job unless said.

| Job | Median | Worst | What fills it |
| --- | --- | --- | --- |
| Fallow's sample of the catalog's domain | 2,932 | 3,184 | one test run for each edit; 41% is retries |
| The catalog's mutants, each of four parts | 1,606 to 1,818 | 1,995 to 2,228 | seven story files for every mutant, then its proof |
| Similar code, `ci.yml` and Fallow's copy | 1,214, 1,220 | 1,459, 1,415 | about 270 scans, then a review of each discovery made twice |
| The access model's mutants, each of two parts | 875, 887 | 1,416, 1,447 | the prover, much faster since the night of the 24th |
| The proofs, the search and the fold | 925 | 1,258 | the same work `ci.yml`'s night does |
| Relevance | 901 | 1,519 | reads of GitHub, one after another |
| Fallow's sample of the usage domain | 401 | 510 | as the catalog's |
| The mutants only stories hold | 519 | 655 | every listed test file, though one failure is enough |
| More walks over the whole model | 442 | 531 | the search, then 5,000 walks, on one core |

The prover grew faster between the nights of the 23rd and the 24th. On the 24th the walks took 266 seconds, the proofs
job 515, the access model's parts 268 and 352, and the catalog's parts 1,180 to 1,559. One night is not a spread, so the
plan for these jobs waits for more nights on the present prover.

## What a second reading changed

- **Splitting the mutants alone takes 57 to 62 jobs, not 45.** Their jobs spread 1.68 times at their p95, not 1.37.
- **One mutant cannot be split:** `group-groupdecided-patch` took 357 to 606 seconds beside three others. Its time alone
  is not measured. It decides the plan, so it is timed first.
- **Replaying recorded evidence on a quiet night gains nothing.** Three of the four steps between nights changed the
  lockfile, the CLI and the models.
- **A rotating Fallow sample loses its cache.** GitHub drops one unread for seven days, and a turn comes back later.
- **The similar code scan needs eight parts, not six,** when its slices are dealt by index: one slice alone takes 61
  seconds.
- **The walks' test asserts more than that every command is reached.** Split in two, both halves keep the comparison with
  the real code and the list of skipped policies.
- **The separate nightly also runs the catalog's property tests.** The decision to check main once a night does not name
  that step, so it is kept.

Release preparation, the authentication trial and the staging deploy also run over 300 seconds. A person starts them, and
they are in neither stage of this goal.
