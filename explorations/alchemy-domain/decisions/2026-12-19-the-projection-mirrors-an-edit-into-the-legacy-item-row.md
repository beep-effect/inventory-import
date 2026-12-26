---
type: Decision
title: The projection mirrors an edit into the legacy item row until confirm and take-back read the model
date: 2026-12-19
state: superseded
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "Mirror edits into `item`"
  - "Move them to the model now"
recommended: "Mirror edits into `item`"
answer: "Mirror edits into `item`"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-26-confirm-and-take-back-are-answered-by-the-model-alone"
---

# The projection mirrors an edit into the legacy item row until confirm and take-back read the model

## Question

Once an edit stops going through the legacy D1 edit, D1's `item` table no longer sees it, yet the D1 confirm and
take-back still read its revisions to decide what to remove, restore or keep: taking an import back would remove an
item edited since. What keeps the take-back right?

## Answer

Benjamin chose to mirror edits into `item` (the agent recommended the same). For now an edit the model takes also
updates the legacy `item` row: its values, its revision and who changed it, guarded so a stale replay changes nothing,
and with no Activity line of its own. Confirm and take-back keep working unchanged; they move to the model's rows and
copies in a later slice, and the mirror goes with them.

The other option: move confirm and take-back to the model's rows and copies in the same change, a cleaner end and a
much larger slice touching the counts the Result step shows.
