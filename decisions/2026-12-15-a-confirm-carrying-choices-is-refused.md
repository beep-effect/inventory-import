---
type: Decision
title: "A confirm that carries its own choices is refused"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse it"
  - "Send them as acts first"
  - "Leave it, record it"
recommended: "Refuse it"
answer: "Refuse it"
decides: goals/alchemy-domain-uptake#4
governs:
  - apps/inventory/test/server/ConfirmRevision.slow.test.ts
  - packages/catalog/contract/src/Import/Decision.payload.ts#ConfirmRequest
  - packages/catalog/domain/src/Import/Imports.handler.ts#importsEndpoints
---

**Decision:** the import's confirm still accepted Replace and Keep choices carried inside it (its `set`). The screen
no longer sends them that way: each choice goes to the catalog's model as its own act first. A confirm that carried
them was written by D1 but planned by the model without them, so D1 replaced an item the model kept, and the Items
page showed the old item. What does the server do with such a confirm?

**Answer:** refuse it, with words that say to send the choices first. The screen never sends them now, so nobody using
the app meets the refusal, and the split cannot happen again. The other options were sending each carried choice to
the model as an act before the confirm (old clients keep working, but the confirm then names a review the screen was
not shown, and may be refused as moved on) and leaving the path open with the gap written down.

I chose; the agent recommended the same.

**What it changes for the person:** nothing on screen; an API client that sends choices inside the confirm is told to
send them as decisions first.
