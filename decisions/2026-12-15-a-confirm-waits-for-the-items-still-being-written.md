---
type: Decision
title: "A confirm that replaces an item still being written is refused as still saving"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse while still saving"
  - "Refuse for any such item"
  - "Model replaces what it holds"
  - "Keep today's behaviour"
recommended: "Refuse while still saving"
answer: "Refuse while still saving"
decides: goals/alchemy-domain-uptake#4
governs:
  - apps/inventory/src/server/Models.service.ts#ImportCommandsOverCatalog
  - packages/catalog/domain/src/Confirm/ConfirmPress.rules.ts#prepareConfirm
  - packages/catalog/domain/src/Import/Imports.handler.ts#importsEndpoints
  - packages/catalog/domain/src/Confirm/ConfirmPlanStore.port.ts#ConfirmPlanStore
  - packages/catalog/domain/src/Confirm/StillWriting.rules.ts#anotherStillWrites
---

**Decision:** the Items page reads the catalog model. A confirm can replace an item the model has no row for yet:
the earlier import's items are still being written, or the item was stored before the model and the 10-minute copy
has not reached it. D1 then replaced the item while the model kept the old one, and the Items page showed the old
values. What does the confirm do?

**Answer:** refuse it as still saving, only when the item belongs to an import the model holds whose items are still
being written; the person presses again once they are. This follows the standing rule that a press from a screen that
is behind is never silently dropped or applied, and the 2026-11-30 choice for a reopen pressed while items are being
written. An item stored before the model and not yet copied goes on as today until the copy reaches it. The other
options were refusing for any such item (a confirm refused for up to 10 minutes), letting the model replace whatever
it holds (losing the check that the item has not changed since the review) and keeping today's behaviour.

I chose; the agent recommended the same.

**What it changes for the person:** a second import confirmed right after a first that it replaces items of is
refused for a moment with "still saving"; pressing again once the first import's items are written replaces them in
the stored items and on the Items page alike.
