---
type: Decision
title: "a screen's skeleton is a component file named for the screen"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/componentNamesCode.ts
---

[A skeleton is held by its name](2026-11-30-a-skeleton-is-held-by-its-name-not-a-slot.md): `<Stem>Skeleton` in its
component's file. [A screen file holds one component](2026-11-29-a-screen-file-holds-one-component.md), so a
screen's skeleton cannot sit in its `.screen.tsx`, and the first decision did not say where it goes. The kit's
`ReviewSkeleton`, `UploadSkeleton`, `TablePageSkeleton` and `StepsSkeleton` stand in for screens; they sit in
`Skeletons.component.tsx` and are in the ledger of `laws component-names`. Asked by dialog for step 6 of
[goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), the recommended option first. He chose the recommended
option.

- Question: where does a screen's skeleton sit, and what is it named?
- Answer: "Its own component file (Recommended)": a `.component.tsx` in the screen's module, named for the screen.
  `ReviewStepSkeleton.component.tsx` exports `ReviewStepSkeleton`. A component's skeleton stays
  `<Component>Skeleton` in that component's file.
- Rationale: the screen keeps its one component and the name still holds the skeleton, so the law needs no new case,
  only its sentence and the standard said so. Rejected: "Beside the screen, one exception" (`<Stem>Skeleton` in the
  `.screen.tsx`, an exception to one component a screen); "Kit keeps them, renamed" (general skeletons under names
  that start with `Skeletons`).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `component-names`; the kit's four move
  at steps 8 and 12.
- Reverse: let `<Stem>Skeleton` sit in its screen file, as a case of the law.
