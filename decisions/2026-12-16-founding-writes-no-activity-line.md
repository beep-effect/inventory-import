---
type: Decision
title: "Founding an organization writes no Activity line"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "No line"
  - "'Added a person' line"
  - "New 'Founded' line"
recommended: "No line"
answer: "No line"
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/host/src/MemberRowStore.adapter.ts
---

**Decision:** the named operator founds an organization with its first admin. An Activity line names a member as the
one who acted, and the operator who founds is not a member. Does founding write an Activity line?

**Answer:** no line, as today. The founding stays in the record's events. The other options were an "Added a person"
line with the first admin as its own actor, which shows a line nobody pressed, and a new "Founded the organization"
line among the operator's lines, which is new words a person reads.

I chose; the agent recommended the same.

**What it changes for the person:** nothing they read. The first admin's own acts are the organization's first lines.
