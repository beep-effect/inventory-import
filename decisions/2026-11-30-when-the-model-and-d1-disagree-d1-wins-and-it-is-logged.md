---
type: Decision
title: "When the model's counts and D1's disagree at Confirm or Take back, D1 wins and the disagreement is logged"
date: 2026-11-30
state: superseded
governs:
  - apps/inventory/src/server/Models.service.ts#ImportCommandsOverCatalog
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-26-confirm-and-take-back-are-answered-by-the-model-alone"
---

**Decision:** Until the review's own acts move to the model, decisions and matches made in the review are saved only
in D1, so the model's counts for an import can differ from D1's at Confirm or Take back. Which wins.

**Answer:** D1 wins: the person gets what is stored, exactly as today, and the disagreement is logged. I chose; the
agent recommended the same.

**Why:** what the person sees and gets stays as today while the move is half done. Rejected: refusing the press with
the model's reason, which could leave a person unable to confirm or take back until the review's acts move.

**Where:** host-18 (`goals/alchemy-domain-uptake/INVENTORY.md`), the bridge in the confirm and take-back handlers. It
goes with the bridge, when the review's acts and the item writes are the model's.
