---
type: Decision
title: "Laws with identical inputs share one parse"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Run them together"
  - "Keep them separate"
recommended: "Run them together"
answer: "Run them together"
supersedes:
  - "explorations/check-selection/decisions/2026-12-06-ledger-laws-that-read-nothing-from-main-become-cached-tasks"
decides: goals/ci-plan#4
---

# Laws with identical inputs share one parse

Benjamin chose "Run them together" in the December 24 dialog. The agent recommended the same.

The twenty laws with identical inputs share one cached task and one parse. Keep a result for each law and read peak memory on the first CI run. Laws with different inputs keep their own cache keys.
