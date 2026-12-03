---
type: History
title: "ci-speed: seen on CI after steps 15 to 17, 2026-12-03"
description: "31 green pull-request runs after steps 15 to 17: each run's span and longest job, and what sets each now."
date: 2026-12-03
---

# Seen on CI after steps 15 to 17

Every green pull-request run of `ci.yml` created on 2026-12-03 after #735 merged (08:17 UTC) and before 09:45: 31
runs. A run's span is from its first job's start to its last job's end, from GitHub's job times, as in "Ten runs
after" (PLAN.md). Its longest job is that job's own start to end, without the time it waited for a runner. The
shared cache was live for all of them (ci-cache, steps 2 to 4, from 07:45:53), so a pull request ran full property
counts and replayed whatever main had written.

| Run | Created (UTC) | Span | Longest job | Which |
| --- | --- | ---: | ---: | --- |
| 47065396108 | 08:18 | 605 s | 321 s | The root laws |
| 47065592884 | 08:20 | 954 s | 567 s | Check, test and build (all but the two longest) |
| 47067298121 | 08:31 | 235 s | 228 s | The root laws |
| 47067962777 | 08:35 | 1115 s | 1005 s | The search of the model |
| 47068189725 | 08:37 | 1241 s | 1097 s | The model against the review region, and a sample of its mutants |
| 47068404362 | 08:38 | 247 s | 236 s | The root laws |
| 47068899342 | 08:42 | 348 s | 311 s | The root laws |
| 47069198234 | 08:44 | 239 s | 232 s | The root laws |
| 47069945459 | 08:48 | 382 s | 328 s | The root laws |
| 47070212552 | 08:50 | 899 s | 680 s | The model against the review region, and a sample of its mutants |
| 47070428913 | 08:51 | 493 s | 253 s | The root laws |
| 47070558568 | 08:52 | 569 s | 487 s | Slow tests and the data grid |
| 47070481433 | 08:52 | 895 s | 681 s | The model against the review region, and a sample of its mutants |
| 47070780793 | 08:54 | 1115 s | 732 s | The search of the model |
| 47071048680 | 08:55 | 1543 s | 330 s | The root laws |
| 47071176066 | 08:56 | 1240 s | 571 s | The root laws |
| 47071144697 | 08:56 | 2588 s | 821 s | The search of the model |
| 47071484063 | 08:58 | 1206 s | 257 s | The root laws |
| 47072124812 | 09:02 | 1100 s | 270 s | The root laws |
| 47072321226 | 09:03 | 1065 s | 904 s | The search of the model |
| 47072460644 | 09:04 | 1091 s | 825 s | The search of the model |
| 47073065530 | 09:08 | 782 s | 252 s | The root laws |
| 47073177577 | 09:09 | 1715 s | 651 s | Slow tests and the data grid |
| 47073502969 | 09:11 | 834 s | 342 s | The root laws |
| 47074084861 | 09:14 | 1571 s | 686 s | The model against the review region, and a sample of its mutants |
| 47077191566 | 09:33 | 1751 s | 697 s | Slow tests and the data grid |
| 47078588288 | 09:41 | 1460 s | 328 s | The root laws |
| 47078680574 | 09:42 | 1346 s | 270 s | The root laws |
| 47078874369 | 09:43 | 1356 s | 649 s | Slow tests and the data grid |
| 47078901939 | 09:43 | 1560 s | 655 s | Slow tests and the data grid |
| 47078999610 | 09:44 | 1852 s | 335 s | The root laws |

Median span: 1,100 s. Median longest job: 487 s. Against the acceptance's 420 s, neither is met.

## What sets the span now: waiting for a runner

From 09:00 the span is two to five times the longest job: 47071484063 spanned 1,206 s with no job over 257 s,
47078999610 1,852 s with none over 335 s. The repository is public and owned by a user account, so GitHub runs at most
20 of its jobs at once; a pull request's run is nine jobs, and on 2026-12-03 several sessions pushed at the same
time. `ci.yml` already cancels a pull request's run when a new push supersedes it. No change to the jobs moves this:
it is how many runs start at once.

## What sets the longest job

- The root laws: 228 to 571 s, the longest job in 15 of the 31 runs.
- The slow tests and the data grid: 487 to 697 s where longest (step 15's two workers; 499 s in #784's run).
- The model against the review region, and a sample of its mutants: 680 to 1,097 s in four runs. Turbo's summaries
  of three of them: `@inventory/catalog-web#fold` 330, 556 and 626 s, and beside it on the same four cores
  `@inventory/catalog-domain#mutants:sample` 355, 576 and 580 s (47068189725, 47070212552, 47074084861). The sample
  of the catalog's mutants took 38 to 63 s on 2026-11-27 ("Ten runs after"); it is now the fold job's other long
  task, and the two share the runner. Not looked into further here.
- The search of the model: 732 to 1,005 s in five runs, all before #784. On #784's own run (47079543810), the first
  with the smaller search, it took 332 s, `@inventory/catalog-domain#verify` 299 s
  ([step 17](2026-12-03-search-on-pr.md)).
- The proofs: 74 s on #784's run, nothing replayed. The 7.5-minute box holds.
