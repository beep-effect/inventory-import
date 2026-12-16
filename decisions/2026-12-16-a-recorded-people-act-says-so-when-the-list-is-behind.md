---
type: Decision
title: "A recorded people act says so when the list is behind"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/domain/src/People/ListBehind.rules.ts
  - packages/access/contract/src/People/values/ListBehind.value.ts
  - packages/access/contract/src/Access.contract.ts
  - packages/access/domain/src/People/People.handler.ts
  - packages/access/web/src/People/People.atoms.ts
  - packages/access/web/src/People/AddPerson.form.ts
options:
  - "Say it was recorded"
  - "Today's storage words"
  - "Answer at once, no wait"
recommended: "Say it was recorded"
answer: "Say it was recorded"
---

**Decision:** in an organization whose people are the model's facts, an add, a role change or a removal is recorded
first and the People list catches up after. What does an admin read when the act was recorded but the list has not
caught up within 10 seconds? It touches every people act in a founded organization whose rows are behind; for
example, Tom is added while that organization's rows are stopped on a refused adoption.

**Answer:** I chose that it says the act was recorded; the agent recommended the same. The admin reads "Tom Becker was
added. The list will show the change in a moment.", and the same form for a role change and a removal.

**Why:**
- It is true: the act is recorded and nothing is lost.
- Rejected, today's "storage unavailable" words: they say the act failed when it was recorded, so the admin may
  repeat it.
- Rejected, answer at once without waiting: the list read right after may not show the change, with no word why.
