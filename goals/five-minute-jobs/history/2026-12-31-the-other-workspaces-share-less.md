---
type: History
title: The other workspaces' job holds four packages fewer
description: What the first merge group with two test workers in the job of the other workspaces took, why that left too little room under five minutes, and the four packages that moved to a runner with room
---

"Check, test and build (other workspaces)" got a second test worker in #2634, so the tests of the catalog's local store
(`@inventory/catalog-local`), which hold its runner for longest, end sooner. #2634's own merge group (run 53049283283)
was the first to run it. The job took 272 seconds, which is too near 300.

## Why a second worker was not enough

A merge group that changes what every package reads runs all 109 tasks of this job. Four did between 30 December 12:12Z
and #2634's landing, and so did the night of 31 December. That is about one merge group in eight, enough to set the
job's 95th percentile.

| Run | Test workers | Job, s | Tasks, s | Processor time, s | The local store's tests, s |
| --- | --- | --- | --- | --- | --- |
| 52953282331 (night) | 1 | 216 | 174 | 523 | 143 |
| 52988545051 | 1 | 233 | 195 | 516 | 136 |
| 52960569831 | 1 | 320 | 283 | 734 | 175 |
| 53046613639 | 1 | 307 | 269 | 824 | 238 |
| 53049283283 | 2 | 272 | 223 | 808 | 203 |

The last three had slow runners: the same tasks took half as much processor time again. Between the last two the work is
about the same and the second worker saved 35 seconds. It also filled the runner. 808 seconds of work in 223 is 3.6 of
its four cores, so a third worker would gain little, and a runner 10 to 15% slower would pass 300.

Run 53046613639 is #2638's merge group. Its 307 seconds are over the limit and belong to the layout before #2634.

## What moved

Four packages now run with the slowest modeling packages: `@inventory/access-host`, `@inventory/catalog-host`,
`@inventory/ontology` and `@beep/nlp-processing`. That job took 114 to 148 seconds in the same five runs, the least of
the package jobs that run everything. The four were the longest after the local store, and none of their tasks takes a
minute. No job is added, no test is dropped and no limit is changed.

Both layouts ran whole on four cores of the development machine, one after the other, once each:

| Job | Tasks, s, before | After | Processor time, s, before | After | Most memory, GiB, before | After |
| --- | --- | --- | --- | --- | --- | --- |
| Other workspaces | 170 | 131 | 593 | 436 | 2.4 | 2.0 |
| The slowest modeling packages | 80 | 100 | 257 | 360 | 3.2 | 3.6 |

By these ratios a runner as slow as the last one would take about 220 seconds for the other workspaces and about 180
for the slowest modeling packages. Those two are estimates. A pull request reuses stored results, so a merge group that
runs everything is the first to show the real times.

## The other new runner

The app's tests of the page share a runner with the app-map attack tests. In the same merge group that job took 204
seconds, 97 of them the attack tests and 64 the page's. It stays as it is.

## The count

The five-minute count starts again where this change lands, since it changes the time of two jobs.
