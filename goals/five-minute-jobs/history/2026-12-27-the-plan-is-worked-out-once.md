---
type: History
title: "Every job worked the plan out again, slowly"
description: "Why the step that checks a job's plan took up to 33 seconds in a large merge group, what mended it, and how the answers were compared."
---

# Every job worked the plan out again, slowly

Before its work, each job on a pull request or in a merge group derives the plan of the run again and compares it with
the one it was given (`ci plan --verify`). In merge group 52036203833, of 144 changed files, that step took 12 to 32
seconds in every one of its jobs, and 31 or 32 on the runners that hold two parts. The whole CLI starts in under one.

## Where the time went

- **Each glob was made an expression again for every changed file.** A place in the plan is found by asking every
  declared read of every task whether it takes the path. With 144 files, all of them were built 144 times, and once
  more for each part of the table.
- **The whole plan was derived again for every part on the runner**, after it had been derived and printed.

Both are mended: a glob is built once for all the files it is asked about, and the plan derived from the job's own
event and change is the one each part is checked against.

## The answers are the same

The printed plan and the check of two parts, before and after, on the last 14 merges into `main`, each at its own
commit and on one workstation. Every answer was the same to the byte:

| Merge | Changed files | Before | After |
| --- | ---: | ---: | ---: |
| 525bd75288 | 144 | 28.3 s | 2.1 s |
| f519ea4f43 | 131 | 25.2 s | 2.0 s |
| d9b8f44169 | 213 | 23.6 s | 1.8 s |
| a617f01810 | 15 | 5.5 s | 1.6 s |
| a10360d3f1 | 15 | 5.3 s | 1.6 s |
| 63d83e0698 | 16 | 5.3 s | 1.9 s |
| a9faeb1dc9 | 13 | 4.6 s | 1.5 s |
| 31a03ed83e | 9 | 3.8 s | 1.5 s |
| 16f076136b | 3 | 2.6 s | 1.5 s |
| 4bad84c9c9 | 3 | 2.5 s | 1.5 s |
| 0500ba73e3 | 2 | 2.3 s | 1.5 s |
| e9bf224f60 | 3 | 1.5 s | 1.2 s |
| 4924089b66 | 2 | 1.4 s | 1.2 s |
| 5a8db9dfb8 | 1 | 1.3 s | 1.2 s |

A plan with one part taken out is still refused, by the tests and by the command itself.

## Why the week's measurements by hand did not show it

A run started by hand runs every part whatever changed, so it reads no change and works no plan out. The forced runs
of 26 and 27 December therefore left this step out, and a merge group with the same work took up to 30 seconds longer.
The job of the catalog's domain and screens shows it: 288 to 298 seconds in four runs that began on 26 and 27
December, where the step took 30 to 33.

No test holds the time itself. A change that builds the globs again for every file would pass the tests and show only
in this step's time.
