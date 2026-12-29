---
type: History
title: "The after reading"
description: "From 27 to 29 December a code change was certain in a median of 353 seconds and a documents change in 146. The cost was 259.9 billed minutes per merge against 89.6, and why."
---

# The after reading

`bun run beep ci census-pulls --since 2026-12-27T12:08:55Z`, taken at 14:10 UTC on 29 December. It reads 193 runs, and 51
pull requests merged in the window. The time runs from a run being made to the later of the two required gates.

| Class | Answered | Median | p90 | Target |
| --- | ---: | ---: | ---: | --- |
| Code | 68 | 353 s | 493 s | median 600 s, p90 1,200 s |
| Documents | 16 | 146 s | 466 s | median 180 s |

Both classes meet their targets in this window. The goal asks for 20 answered runs of each class after the last change,
and that change is not the same one for both:

- **Code: #2518**, which landed at 11:59:32 UTC on 29 December and moved packages between jobs. Since then 18 code runs were
  answered, with a median of 414 s and a p90 of 704 s. Two more are needed.
- **Documents: #2482**, which landed at 12:08:55 UTC on 27 December and changed how a change is placed in the plan. #2518
  left the rules for a documents-only change alone: such a change under `goals/` starts the same three jobs before and
  after it (runs 52486953745 and 52525011733). So the 16 runs above count, and four more are needed.

No run is started to fill a count.

Six of the 16 documents runs came after #2518. Their median was 226 s, over the target, with a p90 of 474 s. They waited
longer for a runner:
in the two slowest, of 466 and 474 seconds, the first job waited 237 and 247 seconds and worked 132 and 115.

## The cost, and why it is missed

| Event | Billed minutes | For each merge |
| --- | ---: | ---: |
| pull_request | 6,244 | 122.4 |
| merge_group | 4,187 | 82.1 |
| push | 2,101 | 41.2 |
| Other | 722 | 14.2 |
| All | 13,254 | 259.9 |

The target was 89.6. Benjamin decided on 24 December that a miss is
[reported with its reason](../../../explorations/check-selection/decisions/2026-12-24-report-the-missed-cost-target-and-judge-the-week-by-speed.md)
and does not keep the goal open. From 16 to 24 December the cost was 481.8 for each merge.

Three things hold it above the target:

- **Each change is checked three times**: on its pull request, in the merge group and on the push to `main`. The last two
  alone are 123.3 minutes for each merge.
- **The work is spread over many short jobs.** The 1,500 jobs started after 11:59:32 UTC on 29 December
  were billed 4,036 minutes. 737 of those come from rounding each job up to a whole minute, and about 943 from setup:
  checkout, installs and caches. That is about two fifths. Fewer, longer jobs would cost less and would break the
  ceiling of [300 seconds](../../five-minute-jobs/SPEC.md).
- **The rest is work a change asks for.** How much of it a change did not need is
  [check-relevance](../../check-relevance/SPEC.md)'s reading.
