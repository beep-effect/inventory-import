---
type: Decision
title: "a runtime file refuses a literal constant and a schema"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiHoldsCode.ts
  - packages/tooling/tool/cli/test/BlockFiles.test.ts
---

[A module's runtime file holds free-named registry functions](2026-11-30-a-modules-runtime-file-holds-free-named-registry-functions.md)
says a `.runtime.ts` holds no component, JSX or hook, and names neither a literal constant nor a schema. Rule `holds`
of `laws block-files`, built in step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), so passed both in a
runtime file, while it refuses both in a `.atoms.ts`. On 2026-11-30 no runtime file exported either, so no ledger
number rested on the answer. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: does a `.runtime.ts` refuse a literal constant and a schema, as a `.atoms.ts` does?
- Answer: "Refuse both (Recommended)": a runtime file holds its atom runtime, its free-named registry functions, a
  slice's root `<Context>Client` and `<context>Api`, types and tagged errors. A literal constant goes to the
  `.data.ts` beside it and a schema to its own `values/<Name>.value.ts`.
- Rationale: the row then matches what it says it holds wherever the syntax can tell, and it reads as the atoms row
  does. Rejected: "Keep passing both" (a runtime file becomes the one place a constant or a shape can sit unseen).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, the `block-files` rule `holds` pull
  request.
- Reverse: take `schema` and `constant` out of the `runtime` row of `refusedForms` in
  `packages/tooling/tool/cli/src/commands/Laws/internal/uiHoldsCode.ts`.
