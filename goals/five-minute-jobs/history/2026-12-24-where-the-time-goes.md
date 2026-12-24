---
type: History
title: "Where each long job's time goes, and the budget for each"
description: "The jobs of forced merge groups before any change, what dominates each, the predicted time after the change chosen for it, and the ideas a second reading refuted."
---

# Where each long job's time goes

Read on 2026-12-24, before any change of this goal. The first column is hosted: the median and p95 of each job's work
in nine or ten forced merge groups, from its runner's start to its end. The last column is derived, from task times and
processor time in job logs or from prototypes on a workstation. It is a budget to be checked on hosted runs, not a result.

A job's setup takes 46 seconds at the median and 64 at p95. A slow runner takes about 1.5 times the median. So a runner
may hold 160 to 170 seconds of forced work, and a job is planned at 215 seconds or less.

| Job | Median / p95, s | What takes the time | Change chosen | Budget, s |
| --- | ---: | --- | --- | ---: |
| Documentation site | 498 / 676 | Reading 120 packages, then colouring signatures of up to 1.9 million characters | Break long lines; read only what is published | 210 |
| App's slow tests, second half | 513 / 599 | Imports and a migrated database for each file; three waits of 70 s one after another | Waits side by side; named sets | 187 to 230 |
| App's slow tests, first half | 429 / 483 | The same, and `WriteLimits.slow.test.ts` | The same | 187 to 230 |
| Documentation laws | 438 / 485 | One pass of 230 to 273 s over every package, then 240 process starts | No printed signatures in the laws' reading; one process | 190 |
| Slow tests and the data grid | 428 / 475 | `Attack.slow.test.ts`, 118 s | A set of its own | 215 |
| All but the two longest packages | 406 / 435 | Two tasks at a time leave 1.5 of 4 cores idle; 95 to 114 s of generated files | Three at a time; one process for generated files | 210 |
| Promises and ledgers | 387 / 534 | One compiler at a time over 74 batches | tsrs, three at a time, a runner of its own | 190 |
| Shared parse and scratchpad | 380 / 428 | One law scans every block for each name it meets | The cheap condition first, answers kept for each tree | 170 |
| CLI and the catalog's domain | 377 / 481 | 25 documentation tests are half of the CLI's time | The two sets cut again; the domain apart | 205 |
| Root laws | 367 / 449 | Laws that walk every node of every file | Cheaper walks; nine parts | 185 |
| Schema laws | 359 / 395 | `schema-operations:check`, 155 s, after the others | A part of its own | 207 |
| Configs | 345 / 447 | A Node start for each of 247 projects, one at a time | One request to the engine for each, four at a time, two halves | 170 to 205 |
| App and the longest tests | 331 / 464 | One test worker; 60% of it imports | The app alone, more workers | 195 |
| Companion links | 327 / 343 | Resolving 18,702 written links | Tie only the links that can prove a direction | 165 |
| CLI's second test set | 291 / 376 | One test worker on four cores | Three workers | 200 |
| Username and import series | 271 / 293 | Browser journeys, one after another | The journeys dealt again over three runners | 232 |
| Two reviewers | 253 / 322 | The same | The same | 220 |
| Mutants of the models | 64 / 413 | 133 of 331 s are unchanged copies run one after another | Copies side by side | 200 to 210 |
| The fold | 55 / 315 | Three long properties | Two named sets | 225 |

The jobs in the budget come to 40 on a forced merge group.

## Not expected to hold yet

At 1.5 times their budget these pass 300 seconds: the app's slow tests in three sets, `app-map` while
`Attack.slow.test.ts` stays with it, and both halves of the fold. The browser journeys pass it too, but their own spread
between runners was 1.06 to 1.27, which would hold them. Each needs a hosted reading before its split is settled.

## Refuted by the second reading

- **One TypeScript program for many packages in the documentation pass.** A partial run promised 90 seconds. The full
  run read 33,578 records in 308 seconds, against 311 for today's code: the readers are the cost, not the compiler.
- **One program for many packages in the promises law.** One package's declarations typed two expressions of another
  as promises, 2,562 places against 2,560. An answer that can change that way can also hide one.
- **Three compilers at once on TypeScript 7.0.2 for the promises law.** It leaves the job near 290 seconds.
- **Skipping a file in the overloads law when it does not import `dual`.** `{ combine: combineDual }` with an imported
  constant counts today and would be missed.

## Found on the way

- `imports:check` reads the documents and was left out of a change of documents alone.
- `test:second` did not declare 19 of the files its tests read.
- A push's Fallow scan runs 75 to 79 scans, 37 to 39 of them halvings that find nothing.

## First hosted readings

[Run 51649449782](https://github.com/beep-effect/inventory-import/actions/runs/51649449782) of #2364, at
`583f62c24f`, held the companion links change and nothing else. That job took 157 seconds, the law 110 of them. In the
same run, uncached, the promises law took 297 seconds beside the ledgers, the configs law 254, the documentation pass
185, the CLI's second set 307, and the root laws 371 together, `tags:check` alone 338 of those.
