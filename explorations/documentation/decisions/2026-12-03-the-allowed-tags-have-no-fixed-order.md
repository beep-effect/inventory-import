---
type: Decision
title: "the four allowed tags have no fixed order"
date: 2026-12-03
state: answered
---

Raised while writing `docs/standards/documentation.md` (DOC-4): a block may carry `@see`, `@deprecated`, `@default`
and `@category`, and whether they come in a fixed order was not settled. He was asked by dialog, with the
recommended option first, and chose it.

- Question: do the allowed tags come in a fixed order, and which?
- Answer: "No fixed order (Recommended)". The tags may come in any order; the law checks only that each tag is one
  of the four.
- Rationale: an order says nothing to a reader of the reference and would only add refusals to fix. Rejected:
  "Effect's order" (a second rule to learn for no reader's gain); "The brief's order" (the same, in another order).
- Changes: `docs/standards/documentation.md` (DOC-4), `docs/building.md` and the `documentation` skill.
- Reverse: set an order and add it to the law of the block's tags, with a fixer that sorts them.
