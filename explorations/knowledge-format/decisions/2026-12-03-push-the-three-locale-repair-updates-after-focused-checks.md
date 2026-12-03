---
type: Decision
title: Push the three locale repair updates after focused verification
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Push after focused verification
  - Wait for full local results
recommended: Push after focused verification
answer: Push after focused verification
reversal: Wait for the full local changed check before a later push.
---

Question: after the locale repair reached main and both failing laws passed locally on pull requests 921, 922 and 924, could their updated branches start hosted CI while their full changed-workspace checks finished?

Answer: “Push after focused verification (Recommended) — start hosted CI now while local changed checks finish, and still require the exact-head merge gate.” I chose; the agent recommended the same.

Rationale: the two failing laws and the document check passed on each repaired tree. This answer settles push timing for these three updates. Merging still requires the repository gate at the full, verified head.
