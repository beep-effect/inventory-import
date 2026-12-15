---
type: Decision
title: "The history of model calls holds the last 90 closed days"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "The last 90 days"
  - "Every day, for ever"
  - "The last 30 days"
recommended: "The last 90 days"
answer: "The last 90 days"
decides: goals/alchemy-domain-uptake#7
---

# The history of model calls holds the last 90 closed days

**Question.** How many closed days does the history of model calls (`AllowanceDays`) hold? The events it is made from
are kept for ever either way.

**Answer.** I chose; the agent recommended the same. The view holds the last 90 closed days of each organization; an
older day leaves it as a new one closes. The `DayClosed` events stay.

**Rejected.** Every day for ever grows without a reader for it; 30 days is shorter than a quarter.
