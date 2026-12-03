---
type: Decision
title: "each module kind names the one file to copy, and a law refuses a wrong one"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Docs/Map.check.ts
  - packages/tooling/tool/cli/src/commands/Laws/KindGuides.data.ts
  - packages/tooling/tool/cli/src/commands/Laws/KindGuides.schema.ts
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-03-a-kinds-copy-file-and-laws-live-in-a-file-beside-the-registry#the in-the-registry clause"
---

Raised by [goals/reference-grade](../../../goals/reference-grade/SPEC.md), step 10 (the map). He was asked by dialog,
with the recommended option first, and chose it; the agent recommended the same.

The 63 kinds of `Laws/Kinds.schema.ts` name no file, and its header says on purpose that the registry names no file
by its path. The map must say, for each kind, the one file to copy.

- Question: where does "the one file to copy" for each kind come from?
- Answer: "Each kind names one file (`copy`) in the registry (Recommended)". A law refuses a named file that is
  missing or is not of that kind.
- Rationale: written once, read by the map and held by a law, it cannot drift as files move. The registry's "no file
  by its path" rule gives way for this one field. Rejected: "the map picks a file of the kind by a fixed order"
  (the map would change whenever files move) and "only kinds with a canonical example name one".
- Lands with: [goals/reference-grade](../../../goals/reference-grade/PLAN.md), step 10.
- Reverse: drop the field and let the map say "none named".
