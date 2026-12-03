---
type: Decision
title: "Activity reads the model's import lines when the Result step moves"
date: 2026-12-03
state: answered
---

**Decision:** catalog-17, the server half. `ImportBatches` writes a confirm's and a take-back's line to
`importLineRow`, stamped when the items are written. Today's confirm and take-back still write their own lines to
`activity`, stamped when the button is pressed, and Activity reads those. Switching the read changes each such line's
"When", can change its order, and shows a removed member as "A former member". When does Activity start reading the
model's lines?

**Answer:** together with the Result step's move onto the model's tables (catalog-19). Today's confirm and take-back
stop writing their `activity` lines in that same change, so each keeps exactly one line and no table has two
writers. Until then Activity stays exactly as it is.

I chose; the agent recommended the same. The other two were to switch the read now on the server alone, which needs
a rule for older lines and failed-confirm lines that nobody has settled, or to copy the model's lines into
`activity` at the cutover and never change the read.

**What it changes:** nothing now, and nothing stored. catalog-17's server half waits on catalog-19, which waits on
the catalog's screens.
