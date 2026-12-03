---
type: Decision
title: "each law and each standard names its reach on itself, and a check refuses one with none"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Docs/Map.check.ts
  - packages/tooling/tool/cli/src/commands/Docs/Map.rules.ts
  - packages/tooling/tool/cli/src/commands/Laws/Laws.command.ts
  - packages/tooling/tool/cli/src/commands/Laws/Reach.schema.ts
---

Raised by [goals/reference-grade](../../../goals/reference-grade/SPEC.md), step 11 (what another project can take).
He was asked by dialog, with the recommended option first, and chose it; the agent recommended the same.

The acceptance asks that each of the 72 laws of `lawsCommand` and each standard of `docs/standards/` is sorted, "with
none unsorted". The step 10 answers put the map's data on the registry it describes, held by a check
([the file to copy](2026-12-03-each-kind-names-the-one-file-to-copy.md),
[the laws that hold a kind](2026-12-03-each-kind-lists-the-laws-that-hold-it.md)).

- Question: where does each law's and each standard's sort live?
- Answer: "On the thing itself (Recommended)". Each law's command in the laws registry carries a `Reach` annotation,
  each standard a `reach:` key in its frontmatter; the registry's own test and `bun run docs:check` refuse one with
  none, and step 10's map prints it as a column.
- Rationale: one place per law and per standard, read by the map and held by a check, so no second list falls out of
  step. Rejected: "one page `docs/reach.md` checked by docs:check" (a second list) and "the same page with no check"
  (true only on the day it is written).
- Lands with: [goals/reference-grade](../../../goals/reference-grade/PLAN.md), step 11, after root-scripts step 6
  (which removes `CommandsRows` from the same registry).
- Reverse: move the words to one checked page.
