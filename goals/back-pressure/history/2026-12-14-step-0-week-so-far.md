---
type: History
title: "back-pressure: the before week so far, and a CI refusal's read"
description: The three answered rules for a CI refusal applied (#1772 gives a told job its read); one partial pass of check pressure over 2026-12-10 to 2026-12-15 04:00Z, with the late checks' shares, the edit calls against the ceilings, and the gaps the full week must close.
---

# The before week so far, and a CI refusal's read

## The three rules, applied

The orchestrator answered step 0's open questions on 2026-12-10, while Benjamin was away:

- [A CI refusal's written time is unknown](../../../explorations/check-selection/decisions/2026-12-10-a-ci-refusals-written-time-is-unknown.md).
  `check pressure` already stored it as none.
- [A CI refusal repeated on the next push counts each time](../../../explorations/check-selection/decisions/2026-12-10-a-repeated-ci-refusal-counts-each-push.md).
  `check pressure` already counted each failed job.
- [A CI refusal is read at the session's first call that returns its log](../../../explorations/check-selection/decisions/2026-12-10-a-ci-refusal-is-read-at-the-sessions-first-log-call.md).
  Until now the report left the read unknown. #1772 reads the tell's record (`beep/told.ndjson`). When the tell sent a
  job's refusal lines to the owning session, that send is the job's read: it is when the session first sees the log's
  lines. The join is the job's name and the instant it ended. A job the tell did not send keeps an unknown read.
  #1772 also keeps the tell's record eight days instead of 48 hours, so a week's window finds every read.

A CI refusal still has no write, so it stays out of the median. The median and the 90th percentile are taken over
refusals at the edit only, until a join from a CI job to its write exists without a path.

## One pass over the week so far

`bun run beep check pressure --since 2026-12-10T00:00:00Z --until 2026-12-15T04:00:00Z --budget 800`, run once on
DankStation from `main` at `c88361b70`, before #1772. It made 800 calls (4,756 of 5,000 left after) and read 284
runs from the cache. The jobs of 754 runs were read and 310 are left, so the median is withheld, as the command does
for a partial window.

The late refusals of the runs read: 834. Each late check's share:

| Check | Refusals |
| --- | --- |
| The root laws | 133 |
| The root laws, the configs and the schemas | 120 |
| Fallow similar code review | 113 |
| The root laws, the three longest | 99 |
| Check, test and build (all but the two longest) | 96 |
| Fallow audit | 62 |
| The documentation laws | 49 |
| Check, test and build of the CLI and the catalog's domain | 40 |
| Check, test and build of the app and the longest tests | 32 |
| Check and test the catalog's screens | 19 |
| The CLI's tests, the second set | 15 |
| Slow tests and the data grid | 13 |
| The root laws, the scratchpad's tests | 12 |
| Seven other checks | 31 |

The four laws partitions hold 413 of 834 (50%), the two Fallow jobs 175 (21%), the build and test jobs 226 (27%), and the preview, the plan, the review and the model search 20.
Laws and Fallow together are 71% of the late refusals. Those are the kinds steps 2 and 4 bring to the edit.

## The edit calls against the ceilings

The window holds 1,172 edit calls. Their 95th percentile is 3 s 547 ms, under the 5-second ceiling. 31 calls passed
5 seconds: 10 recorded as `claude-code` and 21 with no harness.

Only 192 calls carry a peak; the rest were written by a hook from before the peak was recorded. 43 peaks passed
512 MiB and 10 passed 1 GiB, all `claude-code` calls that passed, the highest 2.33 GiB (5,054 ms). So today's hook
does not hold the 1 GiB ceiling on every call. The SPEC's line is the peak, and [PLAN](../PLAN.md) leaves a ceiling
the record cannot hold to Benjamin.

## What the full week still needs

- **The rest of the runs.** 310 runs are unread. One more pass, an hour or more after this one so the shared quota
  keeps its room, reads them from the cache plus what is left.
- **The edit record's gaps.** The record holds 1,161 calls on 2026-12-10, 6 on 12-13 and none on 12-11, 12-12 or
  12-14. It is filled again on 12-15. The record is one file for each clone, and this pass read DankStation's.
  Lanes that ran on the workers wrote to the workers' clones, and a hook in a checkout without dependencies writes no
  line. Neither cause is proved here. Until the gap is explained, the edit side of the before week is DankStation's
  alone, and the full report says so.
- **The week's end.** The week runs to 2026-12-17. Step 3 waits for that report
  ([decision](../../../explorations/check-selection/decisions/2026-12-14-back-pressure-step-3-waits-for-step-0-report.md)).
