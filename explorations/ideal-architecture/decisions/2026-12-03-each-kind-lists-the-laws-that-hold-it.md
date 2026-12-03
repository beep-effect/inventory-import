---
type: Decision
title: "each module kind lists the laws that hold it, checked against the laws' registry"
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

No kind records which law holds it: `laws block-files` reads every kind, and `boundaries` and `pattern-keys` read
single fields of the registry.

- Question: where does "the law that holds it" for each kind come from?
- Answer: "Each kind lists its laws (`laws`) in the registry (Recommended)". A check refuses a law name the laws'
  registry (`lawsCommand`) does not have.
- Rationale: explicit and checked; deriving it from which law reads which field would name block-files for every
  kind and say nothing. Rejected: "derive it from the fields each law reads".
- Lands with: [goals/reference-grade](../../../goals/reference-grade/PLAN.md), step 10.
- Reverse: drop the field and derive the column from the laws' reads.
