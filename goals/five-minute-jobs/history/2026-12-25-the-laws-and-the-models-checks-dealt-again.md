---
type: History
title: "The laws and the model's checks, dealt again"
description: "Which checks share a runner after 25 December, the measured time of each shared job beside the five-minute limit, and why the four searches of the models do not share one."
---

# The laws and the model's checks, dealt again

Two law jobs passed the limit with almost nothing to spare. In 17 merge groups up to 25 December the ledgers with the
configs took 227 seconds at the median and 292 at most, and the code with the schemas 227 and 276. A slow runner could
push either over 300. Both kept four cores busy to the end, so what shares a runner had to change.

## The laws

The table now gives the schemas and the configs a runner each, and puts the ledgers with the rest of the code's laws.
The weights are the processor time each part takes alone on a hosted runner, 54, 70, 100 and 101. The old weights were
read beside other work: 100 for the ledgers, and 59 for the configs, which need nearly twice the time of the ledgers.

| Law job | Before, median and most of 17 to 23 merge groups | After, one forced run |
| --- | ---: | ---: |
| The ledgers + the configs | 227, 292 | dealt again |
| The code + the schemas | 227, 276 | dealt again |
| The code + the ledgers | | 205 |
| The configs | | 187 |
| The schemas | | 151 |
| The other root laws | 189, 215 | 203 |
| Promises | 217, 235 | 199 |
| The shared parse and the scratchpad | 222, 262 | 167 |
| The schema operations | 188, 212 | 179 |
| The companion links | 154, 173 | 133 |
| The documentation laws | 245, 291 | 198 |

The right column is run 51753720712, the branch's own workflow with every task forced. That run is red. Its throwaway
workflow file broke two rules, a law of the other root laws (`scripts:check`) and a test of the CLI's first set. Five
pairs of similar functions had no verdict, and two parts of that review failed on them: four came from a line since
taken back, and the fifth has its verdict here.
Every other job passed, and a red one still ran everything it held.

The logs of that run and of merge group 51746102272 name the same 68 law checks. The tasks in the four parts that moved
number 27 in both, and all passed. No law's code changed, so none can find less than it did.

The documentation laws are not dealt again. They were the closest to the limit of all the law jobs before this change.

### Two more laws moved

The first five runs with this table showed the parts still uneven. Seconds for the whole job:

| Run | The code + the ledgers | The schemas |
| --- | ---: | ---: |
| 51758420676 | 229 | 123 |
| 51759978576 | 197 | 140 |
| 51761779717 | 289 | 158 |
| 51762101992 | 265 | 112 |
| 51762859643 | 200 | 162 |

A slow checkout, 38 seconds, was part of the 289. The laws themselves took 221. `logging-privacy` and `ontology-terms`
are two of the four longest laws in the code's part, so both now run with the schemas. The weights become 45 for the
code and 126 for the schemas. That is an estimate from each law's share of the time, and the runs after it are the
measurement. The number of jobs and the 68 laws stay the same.

## The model's checks

Four ways to share a runner, each tried six times with every task forced:

| On one runner | Tries | Seconds, the whole job | Room under 300 at the slowest |
| --- | ---: | --- | ---: |
| The catalog's sample of mutants, then the proofs | 6 | 190 to 270 | 30 |
| All four searches at once | 6 | 228 to 361 | over by 61, not kept |
| The catalog's search with the usage and knowledge models' | 6 | 142 to 246 | 54 |
| The access model's search, on a runner of its own | 6 | 176 to 247 | 53 |

Five tries of the first pair ran the proofs a second time, four at once, to see whether that is quicker. It is not. The
seconds above leave that second time out.

All four searches took 361 seconds twice. Five solver processes on four cores took nearly twice as long on a slow runner
as on a quick one. Without the access model's two files the slowest try was 246 seconds, on the slowest processor
GitHub gave us (EPYC 7763, four of the six).

These are cold times. Turbo replays a search until what it reads changes. The catalog's ran in 10 of the last 16 merge
groups, the access model's in 4 of 12.

## How many jobs

A forced merge group starts 41 jobs, as it did before this change: 36 from the table, the plan, the domain
verification, the similar code review and the two required names. The laws take one runner more, the model's checks one
less. The specification asked for 40 or fewer. The laws in one row fewer would give 40 and the times in the first two
lines of the table above, 292 seconds at the slowest. The searches in one row fewer give 361. Benjamin chose
[41 at most](../../../explorations/ci-sharding/decisions/2026-12-25-a-merge-group-may-start-forty-one-jobs.md).

## When the measured window starts

When the last push run of `main` has ended for the change that moved the last two laws. Together they change what most
jobs check out and which work shares a runner, so an earlier run measures other jobs.

One earlier run is left out of any longer reading. In run 51746333761 the Fallow push filled the store of vectors for
the new Fallow version, once, and took 671 seconds.
