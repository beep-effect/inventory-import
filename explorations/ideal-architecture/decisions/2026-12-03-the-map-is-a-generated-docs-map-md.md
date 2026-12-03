---
type: Decision
title: "the map is a generated docs/map.md, and docs/reference.md links to it"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Docs/Map.check.ts
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-03-the-map-names-no-goal-or-exploration-and-links-their-indexes#the goals and explorations section of docs/map.md"
---

Raised by [goals/reference-grade](../../../goals/reference-grade/SPEC.md), step 10 (the map). He was asked by dialog,
with the recommended option first, and chose it; the agent recommended the same.

`docs/reference.md` already exists: step 4's hand-written guide to the reference point, which CI and `Ci.rules.ts`
link to. The SPEC's acceptance line names that file as the map.

- Question: where does the generated map live?
- Answer: "A new generated `docs/map.md` (Recommended)". The map is a whole page written by a command, as
  `docs/commands.md` is; `docs/reference.md` stays as written and links to it, and the SPEC's acceptance line says
  the map is `docs/map.md`.
- Rationale: a page is either generated or written by hand, never half of each, and step 4's guide keeps its links.
  Rejected: "a generated section of docs/reference.md between markers" and "docs/reference.md becomes the map and
  the guide moves".
- Lands with: [goals/reference-grade](../../../goals/reference-grade/PLAN.md), step 10.
- Reverse: fold the page into docs/reference.md between markers.
