---
type: History
title: Review grid row names and values
description: Measured risk and rendering cases for a grid row and its first column.
---

# Review grid row names and values

The review package scan on `a4b451531` measured `GridRow` at 33 cyclomatic and 41 cognitive. The suite recorded 0% coverage and a CRAP score of 1,122. The renderer for an individual column measured 16/16 and 272 CRAP. The callback for the first column measured 12/15 and 156 CRAP. [Package report and coverage](https://github.com/beep-effect/inventory-import/actions/runs/47506972669/artifacts/15927079613).

The branch starts at `451752d84`. Commit `de044ea60` adds five rendering cases before changing the component. They exercise collapsed and expanded field controls, a secondary value under the row name, a missing name, a problem whose column is hidden and a row left out of the import. The next revision separates row headings, cell values and hidden problem-column selection. Both revisions use the same rendering cases.

The first paired run failed on both revisions when the hidden-column fixture passed a string to an optional
reason field. With the corrected fixture on both revisions, all 348 review tests passed. The cases brought
`GridRow` to 100% measured coverage on each revision. Its complexity moved from 33/41 to 28/38 and its measured
CRAP from 33.0 to 28.0. Its column value renderer fell from 16/16 to 6/5.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47510790888/artifacts/15928523105)
and [after](https://github.com/beep-effect/inventory-import/actions/runs/47510790888/artifacts/15929126759).

The next batch separates problem-cell presentation, the proposal explanation and action selection. The public
row cases in `2c19aa3da` cover the caller's own answer, a grouped row's checkbox and a read-only row.
