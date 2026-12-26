---
type: Decision
title: "An item edited on the Items page before a take-back: D1 keeps it, the model's walk removes it, and the disagreement is logged until EditItem"
date: 2026-11-30
state: superseded
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-26-confirm-and-take-back-are-answered-by-the-model-alone"
---

**Decision:** Until `EditItem` (catalog-31, move 4), an edit made on the Items page is saved only in D1. When the
import is then taken back, today's take-back keeps the edited item and names it, while the catalog's model, which never
saw the edit, walks the import's items and removes it in its own record (`itemRow`). What holds until move 4.

**Answer:** Accept it and log it, under "D1 wins and the disagreement is logged": the person keeps what D1 kept, the
screens read D1 as today, and the model's record differs until `EditItem` sends Items-page edits to the model. I chose;
the agent recommended the same.

**Why:** nothing a person reads changes, and the gap closes by itself at move 4. Rejected: sending each Items-page
edit to the model now as `ReplaceItem`, which pulls part of catalog-31 forward with its refusals and tests; and holding
the walk's item commands until move 4, which would leave the `Item` aggregates untouched by a take-back.

**Where:** catalog-22 hosting (`goals/alchemy-domain-uptake/PLAN.md`). The walk `TakeBackItems` compares the
take-back's counts (D1's, as the endpoint sent them) with its own before it records `ItemsTakenBack`, and logs "The
catalog's model and D1 disagree: D1's write goes ahead" once where they differ. It goes with catalog-31 at move 4.
Follows `2026-11-30-when-the-model-and-d1-disagree-d1-wins-and-it-is-logged.md`.
