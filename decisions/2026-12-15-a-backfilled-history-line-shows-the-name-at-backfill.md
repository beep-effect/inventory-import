---
type: Decision
title: "A backfilled history line shows the member's name at backfill time"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Name at backfill time"
  - "Name stored back then"
  - "Put the name on the events"
recommended: "Name at backfill time"
answer: "Name at backfill time"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** imports confirmed between move 3 and the deploy are filled into the history stream by the backfill, from events that carry a member id and not the name at the time. What name does such a line show?

**Answer:** the member's name when the backfill runs, or "A former member" for someone removed since. Every new line carries the name read at the press. The other options were reading the name stored back then from the import's batch row (a new port read), or putting the name on `ImportConfirmed` and `ImportTakenBack` (two proved decides change).

I chose; the agent recommended the same.

**What it changes for the person:** only the lines of imports confirmed between move 3 and this deploy on a stage that is kept; a member renamed since shows the new name there.
