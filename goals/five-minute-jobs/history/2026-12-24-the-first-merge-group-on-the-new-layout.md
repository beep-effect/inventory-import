---
type: History
title: "The first merge group on the new layout"
description: "Every job of the merge group that landed #2368, the first to run main's new workflow with every task forced: 12 of its jobs took over 300 seconds, and which pull request takes each of them."
---

# The first merge group on the new layout

Run [51687647384](https://github.com/beep-effect/inventory-import/actions/runs/51687647384) landed #2368. It is the first
merge group that ran the workflow #2364 brought, with every task forced. The times are GitHub's, from a job's start to
its end.

| Job | Seconds |
| --- | --- |
| The app's slow tests, the first half | 424 |
| Check, test and build (all but the two longest) | 423 |
| Check, test and build of the documentation site | 384 |
| A sample of the models' mutants | 374 |
| Check, test and build of the app and the longest tests | 369 |
| The app's slow tests, the second half | 361 |
| The documentation laws | 347 |
| Check, test and build of the CLI and the catalog's domain | 344 |
| Check, test and build (heaviest modeling) | 340 |
| Slow tests and the data grid | 331 |
| Check, test and build (drivers) | 325 |
| Two reviewers on one draft | 303 |
| The root laws, and their schemas | 297 |

Every other job took 242 seconds or less. The second pull request (#2367) and the documentation pull request change each
of the twelve jobs over 300 seconds. This is one run, so it says where the time is and not what a job's p95 is.
