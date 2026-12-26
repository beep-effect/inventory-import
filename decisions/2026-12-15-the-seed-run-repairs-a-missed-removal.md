---
type: Decision
title: "The seed run repairs a missed removal"
date: 2026-12-15
state: superseded
chose: benjamin
asked: dialog
options:
  - "Seed run repairs it"
  - "Log it, nothing more"
  - "Retry on a second press"
recommended: "Seed run repairs it"
answer: "Seed run repairs it"
decides: goals/alchemy-domain-uptake#4
governs:
  - apps/inventory/test/server/TakeBackSeeded.slow.test.ts
superseded_by:
  - "decisions/2026-12-26-the-copying-of-older-items-stops"
---

**Decision:** a take-back of an import staged before the catalog model also removes its copied items from the model.
When one of those removals fails, D1 has taken the item back but the model still holds it. What happens to it?

**Answer:** the seed run repairs it. The copy that runs every 10 minutes also removes from the model any copied item
that is no longer stored, so a missed removal heals within 10 minutes and the Items page matches what is stored. The
other options were logging the failure and nothing more (the item stays on the page until fixed by hand) and sending
the owed removals again on a second take-back press (a new record of owed items, and the person must press again).

I chose; the agent recommended the same.

**What it changes for the person:** an item a take-back removed leaves the Items page at once, or within 10 minutes if
its removal failed.
