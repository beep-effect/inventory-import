---
type: Decision
title: "Confirm, Take back and Remove on an import the model has no record of do today's write, and log it"
date: 2026-11-30
state: superseded
superseded_by:
  - "decisions/2026-12-25-imports-the-model-has-no-record-of-are-retired"
---

**Decision:** Since host-18 part 2, Confirm, Take back and Remove send their commands to the import's model first.
Some imports exist only in D1: those staged before that change, seeded ones, and in `bun run dev` any import from
before a restart (the dev models live in memory). What a press on one of them does.

**Answer:** It falls back to today's D1 write, as before, and a warning is logged. The import finishes normally,
with no model history. I chose; the agent recommended the same.

**Why:** nobody is stuck on an import they started. Rejected: refusing it as not found, which keeps the model the
only record but leaves such an import removable only, so anyone mid-review when the change ships loses that review.

**Where:** host-18 (`goals/alchemy-domain-uptake/INVENTORY.md`), the confirm, take-back and remove handlers. It goes
when every import has a model record.
