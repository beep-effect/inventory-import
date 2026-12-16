---
type: Decision
title: "Per-function complexity limits"
date: 2026-12-04
state: superseded
chose: benjamin
asked: dialog
options:
  - "10 cyclomatic, 15 cognitive"
  - "15 cyclomatic, 15 cognitive"
recommended: "10 cyclomatic, 15 cognitive"
answer: "10 cyclomatic, 15 cognitive"
decides: "goals/fallow-burndown#2"
superseded_by:
  - "explorations/fallow/decisions/2026-12-04-fallow-seven-and-ten"
---

# Per-function complexity limits

Use a maximum of 10 cyclomatic and 15 cognitive per function. At the opening revision 266 functions exceeded at least one maximum. A cyclomatic maximum of 15 would leave 94 additional functions outside the cleanup. Benjamin chose the recommended limits. The [opening scan](../../../goals/fallow-burndown/history/2026-12-04-baseline.md) gives the published guidance and comparison. A later ruling may change either maximum after reviewing actual cases.
