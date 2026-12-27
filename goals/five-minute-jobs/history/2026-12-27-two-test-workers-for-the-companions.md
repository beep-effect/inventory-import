---
type: History
title: "Two test workers for the app's companions"
description: "How the job of the app's companions came under the ceiling on slow machines, what a test file's own worker costs, and the remedies that were measured and not built."
---

# Two test workers for the app's companions

The checks of the app's companions and github-actions were the second job to come near 300 seconds in the week that
began on 26 December. 16 forced merge groups since that morning gave it a median of 257 seconds and a worst of 296.
A change on its way adds 163 tests to one of its packages, agent-record.

## Why it was slow

Agent-record's tests ran for 190 of those seconds, one file at a time, while the other cores finished their work and
stood idle. No reason for one at a time was written down: it is the default of the package checks. Its tests each use
a home folder of their own. With two workers all 465 passed in six runs, four on four processors and two on two.

A hosted machine decides the rest. The same 26 tasks took from 483 to 764 seconds of processor time.

## What changed

- **Two test workers for this job.** Every test file still has a worker of its own.
- **Three short packages moved to the short packages' runner**: the client, the catalog's contract and the vocabulary.
  That runner had a median of 174 seconds and a worst of 226 over 25 merge groups. A full merge group still starts 41
  jobs.

Seconds of the job on hosted runners of four processors, forced, nothing taken from a cache, every run green:

| | Runs | Median | Worst | Memory at most |
| --- | ---: | ---: | ---: | ---: |
| Main's code, one worker, in merge groups | 16 | 257 | 296 | 2.6 GiB |
| Two workers | 8 | 190 | 262 | 3.2 GiB |
| Two workers and the three packages moved | 4 | 197 | 292 | 3.5 GiB |
| Two workers, with the tests on their way | 4 | 267 | 308 | 3.6 GiB |
| Two workers and the move, with the tests on their way | 6 | 250 | 282 | 3.2 GiB |

The run of 292 seconds waited 71 of them for GitHub's checkout; its own work took 192. The runner that received the
three packages took 185 to 220 seconds in four runs, and 182, 183 and 241 beside the tests on their way.

**The tests on their way still leave this job close to the ceiling.** Of their 198 seconds of test time on a
workstation, 34 are one test (`HeldWorlds.test.ts`, 63 machines made by chance) and 27 are `EraseList.test.ts`. The
change that brings them is not in `main` yet, so they were measured on a branch that is never merged. Starting
agent-record's own program instead of the repository's CLI in six of its test files would save 0.15 seconds a start,
about five seconds in all, and was left.

## What a worker for every test file costs

Vitest starts a worker for each test file, and each loads Effect and the package anew. The processor seconds of a whole
package's tests, on one workstation with one worker, as they run now and with the worker kept between files:

| Package | Test files | Now | Worker kept | Tests that then fail |
| --- | ---: | ---: | ---: | ---: |
| model-app, slow tests included | 62 | 183 | 58 | 5 |
| yaml | 183 | 170 | 64 | 0 |
| markdown | 140 | 126 | 52 | 0 |
| agent-record | 53 | 126 | 116 | 0 |
| github-actions | 132 | 77 | 15 | 4 |
| github | 122 | 66 | 13 | 0 |
| infra | 25 | 63 | 33 | 3 |
| rdf | 60 | 53 | 21 | 0 |
| access web | 42 | 46 | 11 | 14 |
| review | 59 | 40 | 10 | 3 |
| patches | 23 | 36 | 19 | 1 |
| catalog contract | 45 | 29 | 7 | 0 |
| client | 39 | 28 | 4 | 5 |
| vocabulary | 10 | 27 | 24 | 0 |
| text | 39 | 22 | 6 | 0 |

Each was run once, in one order. The failures read were of files that replace a module or change the environment before
the code reads it. A kept worker could also let a test pass because of what an earlier file left behind, so it changes
how far a green test can be trusted. It is not built.

**The generated examples are a narrower case.** 1,360 of about 3,700 fast test files are written by
`bun run beep docs examples` under `test/doc-examples/`, and nobody edits them. In six packages of this work
they went from 53 to 14 processor seconds with a kept worker, all green in one order.

Two other ways gave little: Node's compile cache takes about 10% off github-actions' tests, and threads in place of
processes 3%.

## Runs to leave out of the week

All were started by hand on a branch and do not count in the census's three events:

- run 52060431010, attempts 1 to 8: two workers;
- run 52064117723, attempts 1 to 4: two workers, with the tests on their way;
- run 52070911128, attempts 1 to 7: two workers and the move;
- run 52072871639, attempts 1 to 8: two workers and the move, with the tests on their way.
