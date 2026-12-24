---
type: History
title: The reading before the December 24 CI changes
description: The December 16 to 24 census missed the speed and cost targets. The original baseline is recounted using the same cancellation rule.
---

# Before the CI changes

The saved `bun run beep ci census-pulls --since 2026-12-16T00:00:00Z --until 2026-12-24T00:00:00Z`
reading covers eight UTC days. It includes 1,812 completed ci.yml runs at their latest attempt, excluding
35 earlier attempts. Of 364 pull requests read, 328 merged. The denominator includes all 328 and the numerator
includes runs of unmerged changes. There were 5.5 runs and 2.4 cancellations per merge.

| Event | Runs | Cancelled | Old minutes | Corrected minutes | Corrected minutes in cancelled runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| pull_request | 1,157 | 635 | 106,351 | 103,930 | 53,212 |
| merge_group | 380 | 77 | 37,514 | 37,314 | 5,369 |
| push | 258 | 58 | 13,892 | 13,186 | 1,203 |
| Other | 17 | 6 | 3,608 | 3,608 | 1,316 |
| All | 1,812 | 776 | 161,365 | 158,038 | 61,100 |

The correction takes **492.0 to 481.8 minutes per merge**. The 89.6 target was missed. None of the
3,327 minutes removed represents faster execution. The cached jobs omit runner IDs. For cancellations
only, a start at or before creation stands in for no runner. An assignment in the same second could be missed.
GitHub showed runner ID zero on the cancellation in run 49685239365. Fresh jobs use the runner ID.
The later listing included four uncached runs outside the saved sample. The cached 1,812 reproduce the old total.

For the [original December 1 to 8 baseline](2026-12-09-step-0-before-week-numbers.md), the 3,055 nonempty
attempt files saved locally on December 8 reproduce all 169,599 minutes of the 3,609 reported runs.
The same timestamp rule removes 18,049 minutes, leaving **151,550 / 946 = 160.2** instead of 179.3.
This reconstruction relies on the cache write cohort and the matching original sum. It cannot identify every
empty attempt from the original listing. Half the corrected rate is 80.1. The published target stays visible.

In runs 49789978961 and 47549059782 the start preceded creation by one second. Excluding these
cancellations accounts for two of the minutes removed from the December 16–24 reading and five from
the original baseline.

## Comparing relevance

`ci relevance` shares the billing rule with `ci census-pulls`. Both the
[December 15 baseline](../../check-relevance/history/2026-12-15-step-0-before-baseline.md) for December 2, 6
and 9 and the December 16–24 relevance reading started on revisions `5003bfbffa` and `d68d5cfce9` use
the old rule. They count timed cancellations even when no runner took the job, so they can be compared.
The baseline's 54,611 billed minutes, 9,336 minutes in cancelled runs and 23,450.4 irrelevant minutes
have not been recounted. Before comparing a report from the corrected command, recount all three
baseline days with the runner rule used in the corrected columns above.

## Gate times

| First attempts | Runs | Answered | Answered p50 / p90 (seconds) | Green | Green p50 / p90 (seconds) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Code | 1,030 | 400 | 1,338 / 2,966 | 273 | 1,372 / 2,669 |
| Documents | 101 | 96 | 345 / 1,178 | 89 | 344 / 1,633 |

Times run from creation to the later required gate, nearest rank, excluding 26 reruns. An answer requires
both gates to pass or fail on an uncancelled run. Both code targets (600 and 1,200 seconds) and the
180-second documents target were missed. Six of 254 main pushes failed. A fresh seven-day green window
must follow the last CI change or red main.

The [December 22 exception](../../back-pressure/history/2026-12-22-checker-rollout.md) includes 22 bypass merges
and the cancellation of 21 main CI pushes, 17 merge groups and 13 pull request runs. The separate Fallow
push is outside ci.yml. Keep the observed work in the count. This interval cannot show ordinary queue throughput.
