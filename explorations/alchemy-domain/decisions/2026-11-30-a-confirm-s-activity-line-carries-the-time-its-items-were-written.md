---
type: Decision
title: "A confirm's Activity line carries the time its items were written, not the time Confirm was pressed"
date: 2026-11-30
state: answered
---

**Decision:** Under the model a confirm's items are written a moment after the press, by the saga (catalog-18), and
`ImportBatches` writes the confirm's Activity line ("Created N items from <file>") when `ItemsWritten` arrives
(catalog-17). Which time the line carries.

**Answer:** The time the items were written. I chose; the agent recommended the same.

**Why:** "Created N items" is true only from then, and it agrees with Q7: the Result step shows no counts until the
items are written. Rejected: the time Confirm was pressed, as today, which would date the line before the items
existed.

**Where:** catalog-17 (`goals/alchemy-domain-uptake/INVENTORY.md`), the line `ImportBatches` writes on `ItemsWritten`.
