---
type: Decision
title: "a hook file also holds the React contexts its hooks read"
date: 2026-11-30
state: answered
governs:
  - packages/foundation/ui-system/form/src/Form.hook.ts
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiHoldsCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
  - packages/tooling/tool/cli/test/BlockFiles.test.ts
---

Step 8 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) splits the form package's `FormHook.component.tsx`.
One line there makes two React contexts and two hooks together
(`export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()`), and
`createFormHook` and three test lines need the contexts as values. No kind of UI file held a React context: rule
`holds` of `laws block-files` let a `.hook.ts` export only `use<X>` names, and a component file refuses a lowercase
value. It touches 1 file and 2 names. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: where do the form layer's two React contexts live?
- Answer: "In the hook file (Recommended)": a `.hook.ts` may also export the React contexts its own hooks read.
  `Form.hook.ts` holds all four names. The hooks row of the law and its sentence change, with a test, in step 8's
  pull request.
- Rationale: it is true to what the file is, with no exception and no import cycle. Rejected: "A runtime file" (the
  law passes it unchanged, but a runtime file's sentence, the atom runtime and registry functions, is not true of
  it); "Keep one exception" (the file's 9 places stay in the ledger, which then cannot reach empty at step 14).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 8.
- Reverse: let the hooks row refuse every name that is not `use<X>` again, and move the contexts to the file the
  new answer names.
