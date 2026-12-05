---
type: History
title: Review standing and grid width traversal
description: Integration of the pending review builders with precedence, sampling bounds, and cache lifetimes preserved.
---

# Review standing and grid width traversal

The standing rules collect the last applied fix per column through a lazy iterable and read reverted fixes into
the problem list in source order. The original problem still comes first. The problem traversal folds the first open question and kept rival while emitting accepted fixes. Record
construction applies the original ordering of applied fixes, accepted problem fixes, and typed edits. A live
proposal can replace the mark on its column without writing a cell. Duplicate columns keep their first entry
position and last value, and `__proto__` can be written as an own key. With no writes, the sparse source record
is reused. The recheck still runs only after typed edits and receives the written cells.
[Standing rules](../../../packages/review/src/Draft/Standing.rules.ts)

The keeper fold walks the decisions in their existing order, gives each rival to its first keeper, and then adds
caller-supplied leave-outs only when a decision kept a row. Untouched views and the row-id index still use their
original cache lifetimes. The index stays lazy.

Grid widths fold the status, unmarked text, marks, and action maxima in their existing measurement order. The
longest-text sample still fills 40 slots in input order, replaces the first shortest slot only for a strictly
longer value, and measures the retained slots in slot order. Its sample storage stays bounded by the cap and
selection still takes at most one bounded scan per input. Sampling consumes the displayed values directly and
keeps only the retained slots. The action-availability preflight still short-circuits.
[Grid width rules](../../../packages/review/src/Grid/GridWidths.rules.ts)

Validation was deferred to CI under the workstation compute constraint.
