---
type: History
title: "The first scheduled nights"
description: "What each job of the three scheduled nights of 25 December took, how far the relevance report came, and where the time of the longest jobs of a merge group goes."
---

# The first scheduled nights

The nights were rebuilt on 24 and 25 December. These are the first ones the schedule started since then. Seconds are the
whole job, from the runner's start to its end.

| Night | Run | On `main` at | Jobs | Longest | Red |
| --- | --- | --- | ---: | ---: | ---: |
| CI | 51772080330 | `9d4015484f` | 54 | 273 | 0 |
| Proofs | 51810042343 | `36c141d72d` | 24 | 198 | 0 |
| Fallow | 51817458445 | `36c141d72d` | 31 | 236 | 0 |

The longest were the app's third set of slow tests, the longer walks over the whole model, and a sample of Fallow's
mutants of the catalog. The app's third set has been [dealt again](2026-12-25-the-slow-tests-dealt-again.md) since.

The eight parts of the similar-code scan took 132 to 239 seconds. This is the first scheduled night that
[compares the last files with each other](2026-12-25-the-pairs-the-night-never-compared.md), and every pair it found has
a verdict.

This is one night of each kind. It shows that a night can stay under 300 seconds, and it cannot show a 95th percentile.

## The relevance report is not finished

Its four reading steps took 187 to 208 seconds, under the limit. They read the turbo times of 126 runs, and 271 are
left. The report prints nothing until every run of the week is read, so the night ended with the job
`Weekly CI relevance is UNFINISHED`, as it was built to. The first step read none: it spent its time on listing the
runs. The next nights go on from what was kept. No scheduled night has printed the report yet, so the job that prints it has
no scheduled time.

## Where the longest jobs' time goes

Medians in seconds over the merge groups of 25 December from 10:00 to 14:41 UTC, before the slow tests were dealt again:

| Job | Whole job | Its own work | Checkout | Install |
| --- | ---: | ---: | ---: | ---: |
| The catalog's domain and its screens | 252 | 173 | 7 | 15 |
| The app's slow tests, the second set | 245 | 197 | 9 | 17 |
| The documentation laws | 237 | 174 | 16 | 20 |
| The shared parse, the scratchpad and the tests' configs | 233 | 166 | 16 | 20 |
| Import series and API reference | 231 | 183 | 9 | 19 |
| The documentation site | 224 | 162 | 9 | 19 |
| The root laws, promises | 222 | 178 | 17 | 14 |

A fifth to a third of each job is not its own work: the checkout, the install, and the steps that start the
runner and keep its results.
