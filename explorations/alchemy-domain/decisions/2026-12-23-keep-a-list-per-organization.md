---
type: Decision
title: "Keep a list per organization"
date: 2026-12-23
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/kernel/src/OrganizationRecords.port.ts
  - goals/alchemy-domain-uptake/INVENTORY.md
options:
  - "Keep a list per organization"
  - "Delete in a maintenance window"
  - "Leave it out of this goal"
recommended: "Keep a list per organization"
answer: "Keep a list per organization"
---

**Question.** How should deletion find all of a departed organization's records when a removed member's
old email claim or a removed import no longer shows anywhere?

**Answer.** I chose a lasting list per organization. The agent recommended the same. Fill it for existing
records too. Refuse changes to that organization while the delete runs.

**Why.** The current directory and import list can lose the very keys needed to carry out the
[departure decision](2026-12-15-an-organization-that-leaves-takes-everything-of-its-own.md).
A maintenance window would interrupt other organizations. Leaving deletion out of this goal would
leave those records behind.
