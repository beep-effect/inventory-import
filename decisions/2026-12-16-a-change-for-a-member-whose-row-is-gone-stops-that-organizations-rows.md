---
type: Decision
title: "A change for a member whose row is gone stops that organization's people rows until repaired"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Stop until repaired"
  - "Skip it and go on"
recommended: "Stop until repaired"
answer: "Stop until repaired"
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/host/src/MemberRowStore.adapter.ts
---

**Decision:** once people are the model's facts, `MemberRows` writes each recorded change to the stored member rows. A
role change or a removal can arrive for a member whose stored row is gone: deleted with the account when an account is
deleted, or by one of Better Auth's own routes before they close. What does `MemberRows` do with it?

**Answer:** it stops that organization's people rows until the row is repaired. The write fails and is tried again;
nothing is skipped, so the record never says a role changed or a person was removed without the row changing and its
Activity line written. Later people changes in that organization wait behind it; other organizations go on. The other
option was to skip the change and go on, which leaves the record saying changed or removed with no row change and no
Activity line.

I chose; the agent recommended the same.

**What it changes for the person:** nothing while member rows change only through the app. If a row is deleted outside
it, that organization's People and Activity pages show their error sentence until the row is repaired, once those pages
read through the model; until then the failure shows in the logs only.
