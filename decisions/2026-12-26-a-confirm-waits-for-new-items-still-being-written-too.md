---
type: Decision
title: "A confirm also waits when a new item is one another import is still writing"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Make it wait too"
  - "Keep today's behaviour"
recommended: "Make it wait too"
answer: "Make it wait too"
decides: goals/alchemy-domain-uptake
governs:
  - apps/inventory/src/server/Models.service.ts#ImportCommandsOverCatalog
  - packages/catalog/domain/src/Confirm/ConfirmPress.rules.ts#prepareConfirm
  - packages/catalog/domain/src/Confirm/StillWriting.rules.ts#anotherStillWrites
  - packages/catalog/domain/src/Import/Imports.handler.ts#importsEndpoints
  - packages/catalog/domain/src/Confirm/ConfirmPlanStore.port.ts#ConfirmPlanStore
---

**Decision:** two files imported close together hold the same new item, for example SKU SHH-9574. The first is
confirmed and its items are still being saved when someone presses Confirm on the second. A confirm that replaces an
item still being written already waits (`decisions/2026-12-15-a-confirm-waits-for-the-items-still-being-written.md`).
Does one that counts the item as new wait too?

**Answer:** make it wait too. Keeping today's behaviour would have let the second confirm through at once: the item is
stored only once, but the button counted the row as new and it ends as Already there. This extends the 2026-12-15
decision to new items and leaves the rest of it as it is.

I chose; the agent recommended the same.

**What it changes for the person:** a confirm that names a new item another import is still saving is refused for a
moment with "Try again in a moment.", and nothing is written. Once the first import's items are saved, the review shows
that row as Already there, so the count on the button is the count that gets in.
