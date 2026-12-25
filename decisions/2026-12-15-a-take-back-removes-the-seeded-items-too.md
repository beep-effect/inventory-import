---
type: Decision
title: "A take-back removes the seeded items too"
date: 2026-12-15
state: superseded
chose: benjamin
asked: dialog
options:
  - "Remove them too"
  - "Refuse that take-back"
  - "Leave the copies"
recommended: "Remove them too"
answer: "Remove them too"
decides: goals/alchemy-domain-uptake#4
governs:
  - apps/inventory/src/server/Models.service.ts#ImportCommandsOverCatalog
  - apps/inventory/test/server/TakeBackSeeded.slow.test.ts
  - apps/inventory/test/server/FailedWrites.slow.test.ts
  - packages/catalog/domain/src/Import/Imports.handler.ts#importsEndpoints
superseded_by:
  - "decisions/2026-12-25-imports-the-model-has-no-record-of-are-retired"
---

**Decision:** items stored before the catalog model are copied into it once so the Items page shows them. When an
import staged before the model is taken back, its stored rows go; what happens to the copies the model holds?

**Answer:** remove them too. The old take-back also sends `RemoveItem` for each of its items, so the Items page shows
what is stored and each item keeps its history in the model. The other options were refusing the take-back of such an
import (people lose an action they have today) and leaving the copies (the page would show items no longer stored).

I chose; the agent recommended the same.

**What it changes for the person:** after taking back an old import, its items leave the Items page as they leave the
stored records.
