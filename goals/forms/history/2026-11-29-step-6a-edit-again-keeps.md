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

Filled in by the orchestrating session.
