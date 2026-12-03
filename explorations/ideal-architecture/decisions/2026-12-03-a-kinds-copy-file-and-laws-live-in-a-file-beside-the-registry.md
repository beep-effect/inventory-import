---
type: Decision
title: "a kind's file to copy and its laws live in a file beside the kinds' registry, not as fields of a kind"
date: 2026-12-03
state: answered
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-each-kind-names-the-one-file-to-copy#the in-the-registry clause"
  - "explorations/ideal-architecture/decisions/2026-12-03-each-kind-lists-the-laws-that-hold-it#the in-the-registry clause"
reversal: "Move `copy` and `laws` onto `Kind` in the kinds' registry as two fields, and delete the separate record."
governs:
  - packages/tooling/tool/cli/src/commands/Laws/KindGuides.data.ts
---

Raised by [goals/reference-grade](../../../goals/reference-grade/SPEC.md), step 10 (the map), when the map was built.
I was asked by dialog, with the recommended option first; I chose it, and the agent recommended the same.

The answers [each kind names the one file to copy](2026-12-03-each-kind-names-the-one-file-to-copy.md) and [each kind
lists the laws that hold it](2026-12-03-each-kind-lists-the-laws-that-hold-it.md) put both fields "in the registry".
The build put them in `Laws/KindGuides.data.ts`, one record keyed by the registry's closed list of endings.

- Question: do `copy` and `laws` stay in the separate file, or move onto `Kind` as fields?
- Answer: "Keep the separate file (Recommended)". `copy` and `laws` stay in `Laws/KindGuides.data.ts`, beside the
  kinds' registry. The checks are unchanged: the type-check refuses a kind with no entry, and `bun run docs:check`
  refuses a file to copy that is missing or of another kind and a law that `bun run beep laws` does not have.
- Rationale: the registry's header keeps naming no file by its path, and a lane that changes what a kind holds does
  not meet a lane that changes its example on one hunk, while the closed list of endings keeps the two in step.
  Rejected: "Move both onto `Kind`" (65 records touched, and the registry names files by path).
- Lands with: [goals/reference-grade](../../../goals/reference-grade/PLAN.md), step 10.
- Reverse: move `copy` and `laws` onto `Kind` as two fields and delete the separate record.
