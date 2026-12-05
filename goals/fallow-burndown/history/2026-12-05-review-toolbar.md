---
type: History
title: Review grid toolbar
description: Source revisions and behavior checks for the desktop and tablet controls extracted from the review region.
---

# Review grid toolbar

The opening scan measured `RegionBody` at 107 cyclomatic and 191 cognitive. The toolbar had two copies of the table controls, one beside search on a wide screen and one on the second row on a tablet. Both sets had to decide which controls to show while data loads. They now share the same table tools. The toolbar keeps the original positions of search, import, history and the view selector in each layout.

The base is `6d12c2f6e` and the changed source is `963a0481b`. Four server-rendering cases check control order, loading placeholders and separators. The hosted comparison runs the review package suite at both revisions and supplies each revision's own coverage map to Fallow. The rendered toolbar tests cover presentation. They do not drive the region's browser actions. [Paired measurement](https://github.com/beep-effect/inventory-import/actions/runs/47507509832)

The review package suite on `a4b451531` gave `RegionBody` 0% measured coverage and a CRAP score of 11,556. Two further cases render the public `ReviewRegion` with its own table and grid providers. They exercise an embedded review while rows load and when the caller supplies a failure and retry action. The toolbar also uses logical start margins for the two control groups that move to the far end of a row. [Review package coverage](https://github.com/beep-effect/inventory-import/actions/runs/47506972669/artifacts/15927079613).
