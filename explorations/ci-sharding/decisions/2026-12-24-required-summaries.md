---
type: Decision
title: "Required summaries keep their runners"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the rule"
  - "Allow the skip"
recommended: "Keep the rule"
answer: "Keep the rule"
decides: goals/ci-plan#4
superseded_by:
  - "explorations/check-selection/decisions/2026-12-29-the-two-summary-jobs-are-left-out-on-main#the summaries' runners on a push to main"
---

# Required summaries keep their runners

Benjamin chose "Keep the rule" in the December 24 dialog. The agent recommended the same.

Each required summary keeps its runner and must report success. A skipped summary cannot establish that its dependencies passed, including when a run was cancelled.
