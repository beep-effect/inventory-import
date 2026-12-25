---
type: History
title: What the review of the nights found
description: Six small faults of the nightly jobs, each confirmed by a second reader, and what was changed for each
---

A read-only review of the nights' changes (pull request #2376) gave six findings. A second reader tried to refute each
and confirmed all six, none of them serious.

| Fault | Change |
| --- | --- |
| The turn of the mutants' rotation followed the date a run started on. GitHub starts the schedule up to 21 hours late, so 1, 10 and 14 December had no run and 13 and 16 December had two: three turns would have been skipped | A night is counted from 08:00 UTC, just before the schedule |
| Running a failed turn again on a later night judges other mutants and can pass | The issue says so and names `--turn <index>/<total>` |
| A mutant whose proof runs long was stopped by the step's limit (30 minutes) before the runner's own (60), with no name in the log | `--timeout` is 480 to 1,200 seconds, and turbo prints each line as it comes |
| The story-only job stopped at the first package that failed | `--continue=dependencies-successful` |
| Comments said the eight similar-code parts compare every pair. Fallow reads at most 10,000 functions a run, so two functions past that limit are compared only inside one slice. The scan had this gap before it was cut in eight | The wording. The gap stays, and each run warns with its count |
| The cache action succeeds when a download fails, so the relevance report could have gone on from an empty folder and saved it as the newest | A second look that downloads nothing tells a failed download from a first night |

The dates are from the list of scheduled runs of `proofs-nightly.yml`. The cache's behaviour was read in the action's
source, not reproduced.
