---
type: History
title: Coverage of the plan merge driver
description: Exercise the repository merge driver on the three files Git supplies and inspect the merged file and diagnostics.
---

# Coverage of the plan merge driver

The CLI coverage run measured `mergePlanFile` at 5 cyclomatic and 4 cognitive, with 0% measured
coverage and a CRAP score of 30.0. Its production module at `89c5d0267` matches the measured source at
`e08fa50ba`. The plan tests had reimplemented the driver’s table selection and row merge and passed
only the current side’s prose to the final assembly.
[Full CLI coverage and Fallow report](https://github.com/beep-effect/inventory-import/actions/runs/47512552596/artifacts/15929558229)

The revised tests pass the three files through the production driver in a temporary repository.
They inspect the file Git would receive and the reported row keys and prose conflicts.
The cases cover independent status changes, additions in either order, edits to two cells of one row,
and competing edits to one cell. Two further cases exercise conflicting prose alone and together with
a row conflict. The hosted comparison runs the same two CLI test files against the same driver source.
