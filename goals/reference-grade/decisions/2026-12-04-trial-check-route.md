---
type: Decision
title: "Use draft pull requests for the inside trials"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Draft PR, closed after"
  - "beep-worker only"
  - "Draft PR, no preview"
recommended: "Draft PR, closed after"
answer: "Draft PR, closed after"
---

I chose; the agent recommended the same.

Each inside trial pushes `trial/<name>`, opens a draft pull request into `main`, and records its hosted CI run.
The orchestrator closes the pull request unmerged after collecting the trial's receipt.
