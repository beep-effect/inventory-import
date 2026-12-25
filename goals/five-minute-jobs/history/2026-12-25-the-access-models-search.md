---
type: History
title: "The access model's search, and a check z3 leaves on"
description: "Why the search of the access model grew to 207 seconds, the development check in z3-solver that took a third of it, and the two files that now share it."
---

# The access model's search, and a check z3 leaves on

The job with the search of the other models and the proofs took 501 seconds on #2372's run and 438 in its merge group.
It had taken 77 to 239 the same night. Runner noise was the first guess, and it was wrong: the fast runs were of a
branch without #2365, which added rewrites and `RemoveOrganization` to the access model. Before it that search took 1.5
times as long as the usage model's, and after it 3.75 times.

## Where the time goes

Seconds on hosted runners, in the test runner, for the search to three commands with its 200 walks:

| What ran | Access | Usage, same run |
| --- | ---: | ---: |
| As it was | 207 | 52 |
| Without the walks | 123 | 60 |
| Without the walks or the runs on the real model | 123 | 61 |
| On three workers | 277 | 54 |
| Before #2365 | 184 | 46 |

- **About 97 seconds pass before the first sequence.** They are z3's answers about text patterns, and each test file
  asks for them again.
- **Workers do not help.** Verify throws their shares away for this model, because `MailOnAdd` is left out of it.

## The check

A CPU profile showed 26% to 33% of the time in one function: the read of an entry in a WebAssembly table. The published
`z3-solver` is linked with no `-O` flag, so Emscripten leaves its development assertions on, and one of them reads the
table again at every call that may throw. `packages/patches/z3-solver` takes that assertion out.

The same runner ran each pair, first with the patch and then without it. The sequences and what was left undone are the
same in every pair.

| Depth, walks | Runner | With the patch | Without |
| --- | --- | ---: | ---: |
| 3, 200 | Xeon 6975P-C | 174 | 238 |
| 3, 200 | EPYC 9V45 | 140 | 205 |
| 3, 200 | EPYC 7763 | 244 | 364 |
| 3, none | EPYC 7763 | 140 | 191 |
| 1, 200 | Xeon 8573C | 146 | 217 |

Every job that proves, searches or judges a model's mutants uses the same solver, so each should gain. Only the search
was timed.

## Two files, one runner

On the slowest runner the whole search still takes 244 seconds, and about 50 more to set up. So the walks have a file of
their own, `AccessWalks.verify.test.ts`, which runs beside the search. The depth, the number of walks, their length and
their seed are what they were. The walks file asks the first 97 seconds of questions again, which costs a worker and no
time on the clock.

The walks are not the same to the letter. Their number, their commands and the size of what they hold are equal, but the
values z3 fills in can differ, since they depend on what it was asked before.

On #2376's first hosted run, with the patch and both files side by side, the whole job took 170 seconds. That is one run
and its runner's type was not noted, so it says nothing of the slowest.
