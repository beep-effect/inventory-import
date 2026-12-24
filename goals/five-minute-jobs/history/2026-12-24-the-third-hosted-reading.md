---
type: History
title: "The third hosted reading of the first pull request"
description: "Every job of one pull request run on the branch's own workflow, why three tests of the promises law failed there, and what the similar code job costs on a large change."
---

# The third hosted reading of the first pull request

[Run 51662825433](https://github.com/beep-effect/inventory-import/actions/runs/51662825433) of #2364, at
`3de3c173e6`, on 2026-12-24. That commit made the pull request run its own copy of `fleet-ci.yml` for this one run, and
was reverted after it. It is one run, so it shows no p95, and its tasks were not forced. Seconds are from the runner's
start to its end. The second column is [the reading before](2026-12-24-the-second-hosted-reading.md), on main's
workflow.

| Over 300 seconds | Seconds | Before | What is planned |
| --- | ---: | ---: | --- |
| App's slow tests, first half | 531 | 454 | Named sets, second pull request |
| App's slow tests, second half | 472 | 427 | Named sets, second pull request |
| App and the longest tests | 389 | 431 | The app apart, second pull request |
| CLI and the catalog's domain (failed) | 337 | 234 | Each on its own runner, second pull request |
| Documentation laws | 321 | 480 | One process, third pull request |
| Two reviewers | 319 | 299 | The journeys over three runners, second pull request |
| Heaviest modeling | 310 | 234 | Three tasks at once, second pull request |
| Drivers | 309 | 271 | Three tasks at once, second pull request |

| Under 300 seconds | Seconds | Before |
| --- | ---: | ---: |
| Documentation site | 285 | 305 |
| Similar code (failed) | 284 | 169 |
| Mutants of the models | 282 | 419 |
| All but the two longest packages | 275 | 294 |
| Username and import series | 265 | 201 |
| Slow tests and the data grid | 248 | 238 |
| CLI's second test set (failed) | 228 | 352 |
| Ledgers and configs, one runner | 216 | 258 |
| Promises | 205 | 272 |
| Shared parse, scratchpad and tests' configs | 196 | 219 |
| Root laws and the schemas, one runner (failed) | 192 | 295 |
| Domain verification | 189 | 224 |
| Modeling | 186 | 227 |
| Schema operations | 177 | 190 |
| Companion links | 149 | 152 |
| The catalog's screens | 148 | 175 |
| The code's laws | 145 | 176 |

The other jobs took 113 seconds or less. Jobs this branch does not change moved by up to a third between the two runs,
in both directions, so one run cannot say that a job of 280 seconds is safe.

## The failures

- **The root laws** refused the changed `ci.yml`, as they should. The revert ends it.
- **The similar code review** had no verdict for four pairs whose functions this branch edited. They are recorded.
- **Three tests of the promises law** expected what the law has never said. TypeScript 7.0 and tsrs gave the same types
  and the same project for the same trees. With the trees corrected, the checker's half names every planted Promise.
- **The identity law's time limit** counted the clock on a shared runner: 11.8 seconds against a limit of 7. The branch's
  law is no slower than main's, 0.9 seconds against 1.1 for 200 files. The new cut of the CLI's tests moved the file from
  a runner where it had one worker to one where four test processes share four cores. Counting processor time did not
  help: the next run read 12.8 seconds of it. The test now compares 1,000 files with 250 in the same process and allows
  six times. The law reads about three. A copy that scans the package again for each finding read 5.05 over 400 files
  and 100, where the law read 3.09, and the gap widens with the package.

## The similar code job

It took 284 seconds, 189 of them in the scan. The first pass took 141, nearly all of it to embed the functions this
branch changed. The 14 passes after it, which halve the 83 changed files until Fallow's limit of comparisons is not
reached, took 48 together. Smaller first slices would save part of the 48.

Over 92 runs that ended, the job is under the ceiling: a p95 of 130 seconds on pull requests (44 runs, median 68.5) and
103 in merge groups (48 runs, median 66.5). One run passed 300, at 3,675 seconds: #2354, which embedded every function
again for Fallow 4. So the job needs no change for this goal.

## Two gaps of the promises law, on main as here

- The type of a bare name after `=`, in a `return` or in an object is not asked, so `const kept = remoteValue` passes
  where `remoteValue` is a package's Promise.
- In 105 of the 118 packages with a test project, no reference leads the compiler from the package to it. Three test
  files of such packages were read in an inferred project, with no error. An import that only the test project resolves
  would be read as `any`, and pass. No such import is known.
