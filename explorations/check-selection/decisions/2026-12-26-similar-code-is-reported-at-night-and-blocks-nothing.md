---
type: Decision
title: "The similar-code review reports at night and blocks nothing"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Report at night only"
  - "Block near-exact pairs only"
  - "Keep it as it is"
recommended: "Report at night only"
answer: "Report at night only"
supersedes:
  - "explorations/check-selection/decisions/2026-12-10-similar-code-review-runs-at-night-and-fallow-audit-stays-pr-only#a missing verdict fails the night and blocks merges"
  - "explorations/fallow/decisions/2026-12-08-fallow-similar-code-review-is-required"
  - "explorations/fallow/decisions/2026-12-05-fallow-gate-clones-and-similar-code#a similar-code candidate with no verdict fails the pull request"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#it is built only after the CI week ends"
governs:
  - .github/workflows/fleet-ci.yml
  - packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts
---

# The similar-code review reports at night and blocks nothing

**Question.** The similar-code review blocks a pull request until someone writes a verdict on each new pair of
look-alike functions. What should it do from now on?

**Answer.** Report at night only. Benjamin chose it; the agent recommended the same.

**What follows.**

- It stops blocking pull requests and no longer turns the night red.
- The night lists the new pairs. One agent reads them each week and merges the real duplicates.
- Exact copies still block, through `clones:check` and the Fallow audit. The Fallow audit stays on pull requests only.

**Not built yet.** The change edits `fleet-ci.yml`, and the CI week is being measured until 2027-01-01T15:49:37Z. Until
it is built after that, the review blocks as before.

**Rationale.** The review was part of 17 of the 28 red pull request runs since 2026-12-24T12:00Z, and the only failing
job in 10 of the 122 red runs since 2026-12-22. Of the 5,739 verdicts on `main`, 26 say `same-responsibility`; 4,652 say
`related-but-distinct`, 912 `intentional-duplication` and 149 `unrelated`. It rarely finds a duplicate worth merging.

The price is that a true duplicate can sit on `main` for up to a week.

**Rejected.**

- Block near-exact pairs only.
- Keep it as it is.

**Reverse.** Make the review a required job again, and let a missing verdict fail the night.
