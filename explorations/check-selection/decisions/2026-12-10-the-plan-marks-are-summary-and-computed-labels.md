---
type: Decision
title: "Pull request marks from the plan are written to the step summary and mirrored as computed GitHub labels"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Step summary + computed GitHub labels"
  - "Step summary only"
recommended: "Step summary + computed GitHub labels"
answer: "Step summary + computed GitHub labels"
decides: goals/check-selection#2
---

Question: How should a pull request carry its computed marks from the plan (`SPEC.md`: "A pull request carries its
marks from the plan")?

Answer: Benjamin chose "Step summary + computed GitHub labels"; the agent recommended the same (dialog, 2026-12-10).

`ci plan` writes the structured plan marks to `GITHUB_STEP_SUMMARY` and mirrors computed `lane:*` and `skipped:*`
labels onto the pull request (skipped on fork pull requests where `GITHUB_TOKEN` is read-only). No gate ever reads a
label; the gates read the plan outputs bound to the head commit.

Reverse: stop mirroring labels in `ci plan` and keep only the step summary.
