---
type: Decision
title: "A removed person can be added again, under a new member id"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, new member id"
  - "No, removal keeps out"
recommended: "Yes, new member id"
answer: "Yes, new member id"
decides: goals/alchemy-domain-uptake#6
---

**Decision:** once people are the model's facts, an admin removes a person from an organization. May an admin of that
organization add the same person again later?

**Answer:** yes, under a new member id. Removing a person releases the claim their account held on the organization, so
a later add finds the account free and makes a new member. The removed member's id is never used again: an add sent
under it is refused. This is what the People page does today, where every add makes a fresh member. The other option
was that a removal keeps the person out for good, which no admin could then undo.

I chose; the agent recommended the same.

**What it changes for the person:** nothing from today. An admin who removed someone by mistake adds them again by
their email, with the role they choose; Activity shows the removal and the new add as two lines.
