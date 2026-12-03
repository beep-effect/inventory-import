---
type: Decision
title: "the map names no goal or exploration folder, and links the goals' and explorations' indexes instead"
date: 2026-12-03
state: answered
supersedes: "The goals' and explorations' section of docs/map.md under 2026-12-03-the-map-is-a-generated-docs-map-md.md, which listed every folder as active or archive"
reversal: "Bring back the section: docs map lists every goal and exploration folder from its frontmatter, active or archive by status."
governs:
  - packages/tooling/tool/cli/src/commands/Docs/Map.check.ts
---

Raised by [goals/reference-grade](../../../goals/reference-grade/SPEC.md), step 10 (the map), once the map was built.
I was asked by dialog, with the recommended option first; I chose it, and the agent recommended the same.

The first map ([the map is a generated docs/map.md](2026-12-03-the-map-is-a-generated-docs-map-md.md)) listed every
goal and exploration folder, active or archive by its status. Every pull request that added a goal packet then made the
map stale, had to run `bun run beep docs map --write`, and met any other packet's pull request on `docs/map.md`.

- Question: what does the map do with the goals and explorations?
- Answer: "Drop it, link the READMEs (Recommended)". The map keeps the module kinds and the standards. Where the
  folders were, it links [goals/README.md](../../../goals/README.md) and
  [explorations/README.md](../../../explorations/README.md), which say what a packet's statuses mean. A goal packet's
  pull request never needs `docs map --write`.
- Rationale: the map is written from the structure that changes with the code; the goals and explorations change with
  the work, several a day, and each carries its own status. Rejected: "keep only the archive folders" (still stale on
  each close-out) and "keep the section as it is".
- Lands with: [goals/reference-grade](../../../goals/reference-grade/PLAN.md), step 10.
- Reverse: bring back the section, listing each folder from its frontmatter, active or archive.
