---
type: Decision
title: "The retrospective pushes and step 8's replay run in the same window, after the simultaneous cases"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Same window as contention"
  - "Accept the audit's numbers"
  - "Step 8 on tbk-worker"
recommended: "Same window as contention"
answer: "Same window as contention"
decides: goals/check-footprint#13
---

The December 9 window did not reach the three retrospective code pushes (old main `a5d62123b` in an isolated
remote, about 95 minutes), and step 8's replay in the primary clone was inconclusive: another owner moved that
clone's HEAD at 09:23Z.

I chose to run both in the next workstation window, after the simultaneous cases, stopping at 4 a.m. Central
whatever is left. The agent recommended the same.

Turned down:

- **Accept the audit's numbers.** The before number would rest on the audit's reading of nine old pushes, not on
  a measured series.
- **Step 8 on tbk-worker.** It shows the replay in a quiet clone, but not in the primary clone the step is about.
