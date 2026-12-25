---
type: Decision
title: "Fallow similar code review is named in the SPEC as a second indivisible whole-repository pass"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Name Fallow similar code review as a second indivisible exception"
  - "Scope the 8-minute ceiling to check-matrix partitions"
  - "Hold Fallow similar code review to 8 minutes"
recommended: "Name Fallow similar code review as a second indivisible exception"
answer: "Name Fallow similar code review as a second indivisible exception"
decides: goals/ci-plan#4
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-24-each-jobs-p95-is-at-most-five-minutes#the exception to the ceiling"
  - "explorations/ci-sharding/decisions/2026-12-24-the-nights-similar-code-scan-is-split-across-eight-runners#not split across runners"
---

Benjamin chose "Name Fallow similar code review as a second indivisible exception"; the agent recommended the same.

PR `#1507` (merged `2026-12-10T02:26:03Z`) brought `"Fallow similar code review"` from `fallow.yml` into `ci.yml` as
its own job with a 15-minute timeout. In the post-step-4 census (`2026-12-09T16:35:02Z` to `2026-12-10T06:55:57Z`), its
work was `966 s` at p95 on `pull_request` (`947 s` p50) and `963 s` at p95 on `merge_group` (`946 s` p50), and
`840 s` on forced `merge_group` run `48489086749`. Because Fallow's local-model similar-code pass indexes the whole
repository in one run, it cannot be divided across runners without duplicating model setup and indexing.

What was chosen:

- `SPEC.md`'s 8-minute acceptance line is updated to name `"Fallow similar code review"` alongside the search of the
  catalog's model as two whole-repository passes that cannot be divided.
- The job remains in `ci.yml` under its 15-minute timeout and is not split across runners.

Not chosen:

- **Scope the 8-minute ceiling to check-matrix partitions.** Exempts non-matrix jobs by category rather than naming the
  specific indivisible whole-repository pass in `SPEC.md`.
- **Hold Fallow similar code review to 8 minutes.** Leaves `ci-plan` unable to satisfy `SPEC.md` until external changes
  cut Fallow's model scan below 480 s.
