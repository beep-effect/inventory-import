---
type: Decision
title: "The search of the catalog's model stays whole, the one job the 8-minute ceiling does not hold for"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave it whole"
  - "Find the fixed 315 s first"
  - "Split into two reports"
  - "One instance everywhere"
recommended: "Leave it whole"
answer: "Leave it whole"
decides: goals/ci-plan#4
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-09-a-task-over-the-ceiling-is-split-by-sets-of-files#the split of @inventory/catalog-domain#verify"
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-24-each-jobs-p95-is-at-most-five-minutes#the exception to the ceiling"
---

I chose "Leave it whole"; the agent recommended the same. The orchestrating session, asked first under the night's
delegation, answered the same.

The decision to split a task over the ceiling by sets of files named two tasks. One of them,
`@inventory/catalog-domain#verify`, the search of the catalog's model, is one test file running one search, so it
has no sets of files to be split into. `@beep/repo-cli#test` keeps its split.

The build lane read 770 s for the search in a forced merge group, about 315 s of it a cost that does not shrink
with the search, so two half-searches would still be about 540 s each. These times are the lane's reading of hosted
logs and were not checked independently; they are measured again in the census of the week after step 4.

What was chosen:

- The search stays one task on its own runner, with that reason in the partition table. Nothing changes in what is
  searched.
- A pull request replays it from the cache unless the change reaches the model (the full search on a pull request,
  decided the same day), so its time is paid on a change to the model and in the forced merge group.
- The goal's line "No job's work is over 8 minutes at p95 in the census of the week after step 4" is read with this
  one exception: every job but the search of the catalog's model, one search that cannot be divided.
- Measuring the fixed 315 s, and paying it once if that can be done, is owed as its own piece of work. It is not
  part of this goal's done.

Not chosen:

- **Find the fixed 315 s first.** Step 4 and the goal would stay open until it is known.
- **Split into two reports.** It needs Verify to report on part of the model and the lock to cover both halves, and
  each half is still over the ceiling.
- **One instance everywhere.** About 429 s on every event, but it stops searching the invariants across two
  imports, two rows or two groups, which changes what is proved.
