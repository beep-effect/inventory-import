---
type: Decision
title: "a module's runtime file holds free-named functions and Effects that work through the registry"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiHoldsCode.ts
---

Met by the pilot (step 3 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md)). `Notices/Notices.runtime.ts` holds
`leaveTakenUp` and `leaveRemoved`: two plain functions that take the atom registry and write a notice through it.
[The UI layers' batch of kinds](2026-11-29-the-ui-layers-batch-of-kinds.md) names only `<Context>Client` and
`<context>Api` for a runtime file. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: what may a module's runtime file hold?
- Answer: "Free-named registry functions (Recommended)": a module's `.runtime.ts` may hold functions and Effects
  that work through the registry, under their own names. `<Context>Client` and `<context>Api` bind only the slice's
  root runtime file. The pilot stays as built; no caller and no test changes.
- Rationale: no test shows a save that outlives its component, so they are no write atoms, and a plain function
  that is handed the registry already says what it needs. Rejected: "Write atoms only" (the two become write atoms
  in `Notices.atoms.ts`; their callers in `Draft.atoms.ts` and two tests' bodies change); "Effects only" (they ask
  for the registry as a service; their callers run them and two tests' bodies change).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 5; the registry's sentence for `runtime`
  says it, and step 6's law of what a UI file holds reads it.
- Reverse: name the functions in the law's ledger and turn each into a write atom or an Effect in its package's step.
