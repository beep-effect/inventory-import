---
type: History
title: Catalog result counts and facet ranges
description: Compare the checks for an import's recorded counts and the ranges offered by the item filters.
---

# Catalog result counts and facet ranges

The catalog contract suite at `96a00c8d0` exercised both validators at 100% measured coverage.
`addsUp` measured 8 cyclomatic, 1 cognitive and 8.0 CRAP. `spans` measured 8 cyclomatic, 5 cognitive
and 8.0 CRAP. The package was unchanged between that measurement and this batch's base, `087c1831a`.
[Package health and coverage](https://github.com/beep-effect/inventory-import/actions/runs/47511367555/artifacts/15930541875)

An import still checks each reported outcome against the frequency of rows carrying that outcome, then checks the
number of fixed cells and rows against the rows written. The property suite shifts a count from one outcome to
another while preserving the overall total. Item facet ranges still require two absent endpoints for an empty
list, two equal endpoints for one item, and ordered endpoints for several. The facet suite exercises half-ranges,
reversed endpoints, one-item ranges and empty wire values.
