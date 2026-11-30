---
type: History
title: "Step 6a: Edit again keeps only my changes"
description: How the item editor keeps typed changes and takes the latest saved values for untouched boxes after a conflict.
from: goals/forms
---

# Step 6a, 2026-11-29

Built on `forms/step-6a-edit-again-keeps` from step 6.

## What changed

After someone else saves first, Edit again opens on their revision. Each box compares the exact typed value with
the value the editor originally showed. A box that differs keeps what the person typed. Each untouched box takes
the latest stored value. Switches and choices follow the same rule. Another conflict uses the latest stored values
from this retry as its comparison point. A field refusal such as a 400 still restores the entire draft with the
refused box marked.

The dialog's proposed notice reads “The boxes you changed still show what you entered. The other boxes show the
latest saved values. Review them before saving.” The wording is for Benjamin to approve. The API's conflict reason
states that the item changed while the person was editing it.

## What the tests cover

The merge tests cover exact typed spelling, untouched text, switches and choices, and both people changing the
same box to different or identical values. The item editor test types a name and cost, receives a conflict with a
new quantity, presses Edit again, and checks the next Save sends the name and cost together with the other
person's quantity and revision. The existing 400 test checks that Edit again restores the draft and field error.

## Seen on screen

Headless browser, the dev server of this branch on port 5174, a fresh database, after the merge of step 6 and main,
`items_clean.csv` imported as Dana Whitfield (25 items), Items searched for SHH-9574, 2026-11-29.

- Dana opened "Edit Oak Foam Insert": Unit cost 12.33, Qty on hand 3845, Reorder point 402. She typed "Dana wrote
  this." in Description, `410` in Reorder point and `12.40` in Unit cost, and left the editor open.
- In a second browser session Marcus Oyelaran opened the same item, typed `Oak Foam Insert B` in Name, `3900` in
  Qty on hand and `13.00` in Unit cost, and saved: his row read "Oak Foam Insert B, $13.00, 3,900 EA".
- Dana pressed Save: the editor closed, her row read Marcus's values, and the notice read "Changed by someone else:
  Oak Foam Insert B was changed by someone else just before you saved, so your change was not saved. Their values
  are showing." with "Edit again".
- Edit again: above the boxes, "Changed by someone else: The boxes you changed still show what you entered. The
  other boxes show the latest saved values. Review them before saving." Name read Oak Foam Insert B and Qty on hand
  3900 (Marcus's, boxes Dana had not touched); Description read "Dana wrote this.", Reorder point 410 and Unit cost
  12.40 (Dana's; Unit cost is the box both changed, and hers is kept). No box marked.
- Save with nothing more typed: "Saved SHH-9574"; the row read "Oak Foam Insert B, $12.40, 3,900 EA". After a
  reload the editor read the same five values.

Not seen: a switch or a choice changed by either person, the dark theme, a phone's width.
