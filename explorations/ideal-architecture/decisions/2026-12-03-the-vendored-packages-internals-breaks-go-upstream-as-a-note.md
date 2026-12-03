---
type: Decision
title: "the vendored packages' breaks of the internal/ pattern go upstream as a note"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md). The scout found the vendored packages
(`@beep/identity`, `@beep/schema`, `@beep/utils`, `@beep/types` and the kit's vendored components and hooks)
breaking Effect's pattern in a few places: four `./index` keys, folder barrels made of `export *`, and one re-export
from `internal/` (`Struct.ts`). It also found that beep-effect exports `internal/` openly in 37 of its 101 packages
that have one. `bun run beep vendor check` pins the vendored packages' exports. He was asked by dialog, with the
recommended option first, and chose it.

- Question: how far does the goal go for the vendored packages?
- Answer: "Upstream note only (Recommended)". This repository writes a note in `docs/` saying what beep-effect would
  change. No vendored file is edited here, and nothing is changed in beep-effect. Sending the note is Benjamin's.
- Rationale: the fix belongs where the code is owned. A local edit would fail `vendor check`, or be lost at the next
  sync. Rejected: "Also open a beep-effect goal" (a second repository's scope) and "Exempt them silently" (the breaks
  would go uncounted).
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md), step 11.
- Reverse: open a goal in beep-effect, or let the law skip the vendored packages.
