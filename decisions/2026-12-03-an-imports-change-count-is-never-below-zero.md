---
type: Decision
title: "An import's change count is never below 0"
date: 2026-12-03
state: answered
---

**Decision:** Should an import's `changes`, the number of its last change, be limited to 0 or more? The re-pinned
Alchemy prover (3b8fa1b) reads a schema's `make` refusing its input. Undoing a group sets `Undone.at` to
`changes + 1`, which must be at least 1, so while the schema allowed any whole number the UndoGroup proof stopped on
a refusal from a state the schema allowed. No stored import holds a negative count: it starts at 0 and goes up by one.

**Answer:** "Keep the limit (Recommended)". I chose; the agent recommended the same. `changes` in `Import.state.ts` is
a whole number of at least 0, in its own commit of the re-pin's pull request. Nothing stored changes; a negative
count sent or decoded is now refused. `Change` itself stays any whole number, since `letGo` uses -1.
