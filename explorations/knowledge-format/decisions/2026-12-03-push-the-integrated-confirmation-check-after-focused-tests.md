---
type: Decision
title: Push the integrated confirmation check after focused tests
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Push this update now
  - Finish the local check first
recommended: Push this update now
answer: Push this update now
---

Question: when documents-graph step 5 reached main, could the second update to pull request 924 start hosted CI
after its focused tests and document check while the local changed-workspace check continued?

Answer: “Push this update now (Recommended) — start hosted CI while the local check finishes and keep the exact-head merge gate.”
