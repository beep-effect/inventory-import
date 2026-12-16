---
type: Decision
title: "A member row already stored under the added member's id is adopted, with no new Activity line"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Adopt it, no new line"
  - "Keep it as stored"
  - "Stop on any difference"
recommended: "Adopt it, no new line"
answer: "Adopt it, no new line"
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/host/src/MemberRowStore.adapter.ts
superseded_by:
  - "decisions/2026-12-16-an-add-adopts-a-stored-row-only-when-unlinked-or-the-same-account#it adopts the row"
---

**Decision:** the model can add a member whose row is already stored under the same member id in that organization:
the seeded people of preview and staging, and production's people when they become the model's facts. What does
`MemberRows` do with that row?

**Answer:** it adopts the row. The account, the role and "not removed" are taken from the add, and no new "Added a
person" line is written. The rest of the row, its name and any defined role included, stays as stored. A member id stored in another
organization is still refused. The other options were keeping the row as stored with no line, where the row's role or
removal could disagree with the record while the person's session follows the row, and stopping that organization's
people rows on any difference until someone repairs it, which stalls every stage with seeded rows.

I chose; the agent recommended the same.

**What it changes for the person:** nobody shows "Added a person" twice, and a seeded or existing person's role and
access are what the record says.
