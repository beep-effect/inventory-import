---
type: Decision
title: "A Confirm refused for a changed item names what the server knows"
date: 2026-12-01
state: answered
governs:
  - packages/catalog/domain/src/Confirm/ConfirmChanged.rules.ts#itemsChangedFailure
---

**Decision:** Part 23 of [PLAN.md](../PLAN.md) builds the answer that Confirm asks again when an item it would replace
changed since the preview
([decision](../../../decisions/2026-12-01-confirm-asks-again-when-an-item-it-would-replace-changed-since-the-preview.md)),
"naming each item that changed". The confirm request carries only the digest of what the screen was shown, so the
server knows that something it compares with changed, not which item. How does the refusal name it?

**Answer:** Name what the server knows, never more. Benjamin delegated this decision to the orchestrator (night of
2026-12-01); the orchestrator chose it, and the agent recommended the same. The orchestrator's ruling: the sentence
must never say an item changed when the server does not know it did.

- **The one stored item the confirm compares with, and it would replace it.** That item is the one that changed, so
  it is named as changed: "AAA-0002 (Older Bolt) changed since this review, so nothing was changed. Look at it again
  before you confirm."
- **Several items it would replace, and nothing else it compares with.** It names the first for a look and counts the
  rest: "An item this import would replace changed since this review, so nothing was changed. Look again at AAA-0002
  (Older Bolt) and 1 other before you confirm."
- **It also compares with items it would not replace** (an already-there row's item, or a waiting row's). The item
  that changed may be one of those, so the sentence says so: "An item this import would replace, or one it compares
  with, changed since this review, so nothing was changed. Look again at SHH-9574 (Oak Foam Insert, edited) before you
  confirm."

This third form is the agent's addition to the ruling. The ruling named one replacement target "exact". On a re-import
the other rows are already there, and their items are in the digest too, so one target alone is not exact. The item is
named by its SKU and by the name the Items page shows now.

Before (main), the same refusal said: "Someone else changed this import while you were reviewing it. Nothing was
imported: look at what changed, then confirm again." Before this part, an edit of the item between the preview and a
Confirm that sent its Replace with the press was not refused at all, and Replace overwrote it.

**Rejected for now:**
- Store the picture behind each shown digest (a new table and a migration), and compare it on refusal to name
  exactly.
- Have the view carry each compared item's revision and the confirm send it back (a change to the published v1 API).

Both stay open for Benjamin if naming several items exactly turns out to matter.
