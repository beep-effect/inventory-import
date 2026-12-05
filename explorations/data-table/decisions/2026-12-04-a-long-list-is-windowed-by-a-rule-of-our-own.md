---
type: Decision
title: "A long list is windowed by a pure rule of our own, not by react-virtual"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Our own rule"
  - "TanStack core, from atoms"
  - "react-virtual's hook"
recommended: "Our own rule"
answer: "Our own rule"
supersedes:
  - "explorations/data-table/decisions/2026-12-04-a-core-of-our-own-in-atoms#rendering uses react-virtual only"
---

Question: [a core of our own, in atoms](2026-12-04-a-core-of-our-own-in-atoms.md) says rendering uses
`@tanstack/react-virtual` only. The handling slice drew a list of 15,035 rows with a pure rule of our own instead
(about 200 lines, tested by properties, its state in atoms, seen working on screen). Which does the data table keep?

Answer: our own rule. Which rows are drawn is a pure function of the scroll offset and the measured heights
(`table/RowWindow.rules.ts`), its state is held in atoms, and the focused row is always drawn so the keys never lose
it. A list of 500 rows or fewer is not windowed. "I chose; the agent recommended the same."

Rationale: the table has two kinds of row, both 37 px, so a prefix sum and a search do the work and can be tested as
a rule, with no second state beside the atoms. Rejected: TanStack's `Virtualizer` class driven from atoms, as the
review grid does (its own mutable state to keep in step; the review grid's adapter needed a private method);
`useVirtualizer`, as the decision's words say (it keeps its state in React hooks, which `bun run check` refuses in
our code, so it needs an exception).

Reverse: a new decision that names TanStack's virtualizer; the rule sits in `table/RowWindow.rules.ts` and
`primitives/RowWindow.*`, and the frame and the keys do not change.
