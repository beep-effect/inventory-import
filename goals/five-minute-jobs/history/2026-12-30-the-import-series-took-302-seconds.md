---
type: History
title: "The import series took 302 seconds"
description: "One browser job went over the ceiling on a slow runner. The series now imports the sample three times, and the count of runs starts again."
---

# The import series took 302 seconds

"Import series and API reference" took 302 seconds in run 52678996796, the pull request run of #2580. The runner was
about half as fast as usual: each import took 43 seconds against 19, the whole step 237 against 140. From 29 December
12:00Z to 30 December 04:43Z it was the only job over 300 seconds, in 217 completed runs, and every job was at or under
300 seconds at p95 on each event. The table counts that job alone.

| Event | Runs | p95, s | Slowest before this run, s |
| --- | --- | --- | --- |
| Pull request | 49 | 208 | 239 |
| Merge group | 33 | 204 | 236 |
| Push | 31 | 214 | 233 |

## What changed

The series imported the sample, imported two fresh copies, then ran the take-back, which imports a copy of its own
before it takes it back. The second fresh copy showed nothing the take-back's import does not: a repeat on top of a
repeat, under a file name of its own. It is gone, and the Items count now goes 0, 155, 310, 465, 310.

What the series still checks: the API reference, an import on an empty site, a repeat, a second repeat, the take-back
with its Activity line, that each import left its file and its records, and that TJF-4602 keeps its identity throughout.

One comparison went with the import: that two fresh copies made by the same command carry different file names. The name
holds a random UUID, and a copy that used one again would bring its SKUs again too.

On the slow runner the import left out took 43 seconds, so the same run would have taken about 259. That is worked out,
not measured. The new series passed on this repository's development machine on 30 December.

## The count

The five-minute count starts again where this change lands, since it changes a job's time.
