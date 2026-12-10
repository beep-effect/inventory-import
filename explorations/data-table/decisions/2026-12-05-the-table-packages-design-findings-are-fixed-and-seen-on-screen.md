---
type: Decision
title: "The table package's design-lint findings are fixed in code and theme and seen on screen"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#3
options:
  - "Fix in code and theme, look on screen"
  - "Exempt it like the old table"
  - "Exempt only widths and offsets"
recommended: "Fix in code and theme, look on screen"
answer: "Fix in code and theme, look on screen"
---

Question: `@inventory/data-table` fails the design-system lint (`.oxlintrc.shadcn.jsonc`) 158 times in 12 components:
115 restyles, 27 arbitrary values, 10 inline styles and 6 dynamic classes. The old table passes only because
`ui/src/components` is exempt as vendored code, and the lint takes no disable comment or allow-list. What happens?

Answer: each finding is fixed in the code or in `@inventory/ui`'s variants and theme, and the experiment's table is
seen on screen against today's to show its look is kept. A finding that cannot be fixed, such as a resized column's
width or a row's offset in a long list, is brought back by name. "I chose; the agent recommended the same."

Rationale: a package we wrote keeps the design system's rules, and its look is kept by proof, not by an exemption.
Rejected: the vendored exemption, which is meant for upstream code; exempting widths and offsets now, before knowing
which findings truly need it.

Reverse: a new decision; an exemption is an override in `.oxlintrc.shadcn.jsonc`.
