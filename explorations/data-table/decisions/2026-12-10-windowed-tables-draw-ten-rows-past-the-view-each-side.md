---
type: Decision
title: "Windowed tables draw ten rows past the view each side"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep 10 rows each side as settled."
  - "Change the overscan count."
recommended: "Keep 10 rows each side as settled."
answer: "Keep 10 rows each side as settled."
---

# Windowed tables draw ten rows past the view each side

In `RowWindow.data.ts`, `overscanLines` is set to `10` rows above and below the viewport when a list exceeds the
windowing threshold (`500` rows). Both Result (large imports) and People (large organizations) can cross that
threshold.

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep `overscanLines` at `10`.

Rejected: changing the overscan count without a measured scroll regression.

To reverse: tune `overscanLines` in `RowWindow.data.ts`, in a new decision that supersedes this one.
