---
type: Decision
title: "The orchestrator enforces no cap on open pull requests per goal"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave it out"
  - "Enforce three open PRs per goal"
recommended: "Leave it out"
answer: "Leave it out"
---

# The orchestrator enforces no cap on open pull requests per goal

**Question.** beep-effect caps a goal packet at three open pull requests at once, because every merge forces each
sibling to merge `main` again. Does this repository's orchestrator enforce that cap too?

**Answer.** Leave it out. Benjamin chose it; the agent recommended the same.

**Rationale.** Here `main` has a merge queue, the merge driver of the `merge-conflicts` goal regenerates generated
files, and plan tables merge row by row, so a sibling's catch-up merge is cheap. The sweep still counts each goal's
open pull requests, so a pile-up shows. Rejected: refusing a brief that would open a fourth pull request on a goal
(fewer catch-up merges, slower fan-out).

**Reverse.** A new decision; the sweep's count per goal becomes a refusal in the skill's run procedure.
