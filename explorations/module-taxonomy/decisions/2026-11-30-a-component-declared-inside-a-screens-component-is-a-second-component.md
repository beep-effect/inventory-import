---
type: Decision
title: "a component declared inside a screen's component is a second component"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/componentNamesCode.ts
---

[A screen file holds one component](2026-11-29-a-screen-file-holds-one-component.md), and
[a lazy screen constant](2026-11-30-a-lazy-screen-constant-is-a-second-component.md) at the top of the module is a
second one. `laws component-names` read the top of the module only, and no decision said whether a function
component declared inside the screen's one component counts. None exists today, so the ledger (64 places in 15
files) does not move either way. Asked by dialog for step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md),
the recommended option first. He chose the recommended option.

- Question: does a function component declared inside a screen's one component count as a second component?
- Answer: "Yes, at any depth (Recommended)": the law reads every depth of a `.screen.tsx` and refuses a nested
  component, with the file to move it to.
- Rationale: a component declared inside another is made anew on every draw and loses its state, and it is a second
  component in all but name. Rejected: "No, the top only" (a nested component is the parent's local, held by
  review).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `component-names`.
- Reverse: read the top of the module only.
