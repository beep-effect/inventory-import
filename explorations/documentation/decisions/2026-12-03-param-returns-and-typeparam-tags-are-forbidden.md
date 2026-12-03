---
type: Decision
title: "@param, @returns and @typeParam are forbidden, as in Effect; what a parameter means goes in Details"
date: 2026-12-03
state: answered
---

Raised by research [02](../research/02-effect-jsdoc-conventions.md) and
[04](../research/04-this-repository-census.md): he had asked for consistent `@param`, `@returns` and `@typeParam`
([CAPTURE.md](../CAPTURE.md)); Effect forbids all three (0 uses in `effect/src`, refused by its checker), and here
there are 73 `@param`, 50 `@returns` and 0 `@typeParam` across 8,794 exports. He was asked by dialog, with the
recommended option first, and chose it.

- Question: which rule holds for `@param`, `@returns` and `@typeParam`?
- Answer: "Forbid them, as Effect does (Recommended)". The checker refuses the three tags. What a parameter means
  goes in **Details**. The existing tags are folded into prose in the migration.
- Rationale: the type already states the name and the type, and a line per parameter is the text most likely to
  restate the code or go stale. Consistent use becomes none. Rejected: "Require them, names checked" (about 6,000
  functions gain tags, twice on each dual); "Allow, never require" (keeps today's uneven use).
- Supersedes: the wish in the capture for consistent use of the three tags. `@since` is not decided here.
- Reverse: allow the tags in the checker and add a law that checks each name against the signature.
