---
type: History
title: Cells cited by a recorded row reason or proposal
description: Compare the recording functions that bound spreadsheet text while preserving each case's other fields.
---

# Cells cited by a recorded row reason or proposal

The catalog contract suite measured recordedRowReason at 10 cyclomatic, 9 cognitive and 10.0 CRAP,
and recordedEvidence at 9 cyclomatic, 8 cognitive and 9.0 CRAP. Both functions had 100% measured
coverage. The catalog contract source and tests on the batch base, `d16869363`, match the original
measurement at `96a00c8d0`.
[Catalog contract coverage and Fallow report](https://github.com/beep-effect/inventory-import/actions/runs/47511367555/artifacts/15930541875)

The two recording functions call the same internal helper for the cell, written spelling and vendor
name. A case keeps the fields it originally carried. The callers still handle their own vendor lists,
row locations, differences and remaining text fields. The shared text routine keeps an 80-unit
prefix and the original length, preserving whole characters.

The test-only revision `5b90b85d0` and the refactor exercise the same catalog contract suite.
The regression case compares the complete recorded shapes for a cell, a category spelling, a vendor
name and a legacy explanation. The legacy explanation retains its full text.
