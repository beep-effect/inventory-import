---
type: Decision
title: "Cell readers stay, and person-facing unions go in"
date: 2026-11-30
state: answered
---

The census for [schema-and-unions](../../../goals/schema-and-unions/SPEC.md) found 78 places that clean a cell of
the person's file or branch a row's outcome. 55 are in files the defaults law exempts by the ruling of 2026-11-23
("a cell's clean-up is a proposal, never a decode", [DECISIONS.md](../DECISIONS.md)). One example:
`packages/catalog/domain/src/Review/CellReading.rules.ts:90` reads "1,200.50" into money by hand. Asked by dialog on
2026-11-30. He chose the option the agent recommended.

- Question: does the goal touch these places?
- Answer: "Readers stay, unions go in (Recommended)". The cell readers and the word comparers keep their hand code
  and their exemption. The union work does reach person-facing code: the five outcomes are read with `.match`, and
  `FixGroup` and `CellMark` become unions. The screen is walked after.
- What it changes for the person: nothing they are shown. A lane that would change it stops and asks.
- Rejected: leave all 78 out (the row outcome stays compared by hand in 38 places). Readers as schemas that return a
  proposal (this reopens the ruling of 2026-11-23).
- Where: the census files mark those transformation places `kept`.
- Reverse: mark the lines `open` and reopen the ruling of 2026-11-23.
