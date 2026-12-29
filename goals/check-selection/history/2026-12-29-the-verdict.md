---
type: History
title: "The verdict of check-selection"
description: "Over 27 code runs and 24 documents runs since the last change to each, a code change was certain in a median of 401 seconds and a documents change in 146. A merge cost 178.8 billed minutes against 89.6."
---

# The verdict of check-selection

`bun run beep ci census-pulls`, taken twice at 16:39 UTC on 29 December, once from the last change to each class. The time
runs from a run being made to the later of the two required gates, first attempts of pull request runs only.

| Class | Since | Answered | Median | p90 | Target |
| --- | --- | ---: | ---: | ---: | --- |
| Code | #2518, 11:59:32 UTC on 29 December | 27 | 401 s | 702 s | median 600 s, p90 1,200 s |
| Documents | #2482, 12:08:55 UTC on 27 December | 24 | 146 s | 309 s | median 180 s |

Both classes meet their targets over more than 20 answered runs. The table of jobs a change can start has not changed since
#2518. The [after reading](2026-12-29-the-after-reading.md) says why the two counts start at different changes.

The answer holds from other starting points too. Code since 27 December: 77 answered, median 350 s, p90 490 s. Documents since
#2518: 14 answered, median 152 s, which is fewer than 20 and is shown only for comparison.

## The cost

Billed job-minutes for each merged pull request:

| Event | 27 to 29 December, 67 merges | Since #2518, 35 merges |
| --- | ---: | ---: |
| pull_request | 107.4 | 73.6 |
| merge_group | 75.2 | 65.4 |
| push | 38.5 | 34.7 |
| Other | 10.8 | 5.2 |
| All | 231.9 | 178.8 |

The target was 89.6, so it is missed. The week before the goal cost 179.3. Three things hold it there, with their numbers in
the [after reading](2026-12-29-the-after-reading.md): each change is checked on its pull request, in the merge group and on
`main`; about two fifths of the billed time is rounding and setup, because the work is spread over many short jobs; and the
rest is work a change asks for. By Benjamin's
[decision](../../../explorations/check-selection/decisions/2026-12-24-report-the-missed-cost-target-and-judge-the-week-by-speed.md)
the miss is reported and does not keep the goal open.

## What it does not show

The code count is less than five hours of one day, at the load of that day. A burst of changes adds the wait for a runner: the two
slowest documents runs, of 466 and 474 seconds, waited 237 and 247 seconds for theirs.
