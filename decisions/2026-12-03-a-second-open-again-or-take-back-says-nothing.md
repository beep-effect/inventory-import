---
type: Decision
title: "A second Open again or Take back says nothing, as today"
date: 2026-12-03
state: answered
---

**Decision:** rows 19 and 20 of the table of the refusals' words
([research 11](../explorations/alchemy-domain/research/11-the-refusals-words.md)). Dana presses "Open again" on an
import Ana already opened again (`NotClosed`), or "Take back" on one already taken back (`NotImported`). Today nothing
is said: the page shows the import as it is. The table drafted a sentence for each, because a press is never silently
dropped.

**Answer:** say nothing, as today. The review opens, or the result shows "Taken back". I chose; the agent recommended
the same.

**Why:** the person got what they pressed for, so a message would be noise, and no sentence on screen changes.
Rejected: the drafts "items_messy.csv is already open. …" and "items_messy.csv was already taken back. …".

**Where:** web-21 (`goals/alchemy-domain-uptake/INVENTORY.md`); `NotClosed` and `NotImported` are answered by showing
the import (`packages/catalog/domain/src/Import/Imports.handler.ts`).
