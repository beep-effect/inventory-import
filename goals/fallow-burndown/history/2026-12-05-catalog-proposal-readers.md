---
type: History
title: Catalog proposal keys and readings
description: Keep stored proposal keys readable and preserve flat proposal flags while reducing the decisions in their decoders.
---

# Catalog proposal keys and readings

The [workspace Fallow report](https://github.com/beep-effect/inventory-import/actions/runs/47502898469/artifacts/15925966180)
reported `readGroup` at 15 cyclomatic and 14 cognitive, and `chooseReading` at 10 cyclomatic and 11 cognitive.
This batch starts from `96a00c8d0`. The existing group keys and flat proposal records both remain wire formats.

Commit `505395b02` tests five overlapping keys against the original decoder. A category ending in
`:near` keeps its special meaning, an `ask:` or `suggested:` prefix takes precedence over a value ending in
`:form`, and discontinued and preferred row keys keep their complete row identifiers. Each case also encodes
back to the original string. The proposal reading decoder resolves a stored suggestion first, then uses the
three confidence levels to classify the other records. Incompatible combinations still use the legacy case.

Run the catalog contract suite on both revisions with the same cases and compare the Fallow scores using
each revision's coverage map.
