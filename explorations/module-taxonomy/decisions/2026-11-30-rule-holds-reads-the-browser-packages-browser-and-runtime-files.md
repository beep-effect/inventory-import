---
type: Decision
title: "rule holds reads the browser package's browser and runtime files"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/BlockFiles.check.ts
  - packages/tooling/tool/cli/test/BlockFiles.test.ts
---

Step 7 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) made `@beep/browser`, a foundation package of the
kind browser ([the shared browser package is @beep/browser](../../ideal-architecture/decisions/2026-11-30-the-shared-browser-package-is-beep-browser.md)).
It is a library, so no law of the UI grammar read it: a constant or a schema could land in its `.browser.ts` and
`.runtime.ts` files unseen, in the six source files every UI package imports (`Storage.browser.ts`,
`PageRuntime.runtime.ts`). On 2026-11-30 each of its files held what its kind holds, so no ledger number rested on
the answer. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: does rule `holds` of `laws block-files` read a foundation package of the kind browser?
- Answer: "Yes, read it (Recommended)": rule `holds` reads the `.browser.ts` and `.runtime.ts` files of a package in
  `packages/foundation/browser/<name>/`, as it reads every UI package's. The package stays a library: no other law
  of the UI grammar reads it, and no other kind of its files is read.
- Rationale: these are the files every UI package imports, and
  [a runtime file refuses a literal constant and a schema](2026-11-30-a-runtime-file-refuses-a-literal-constant-and-a-schema.md)
  already. Rejected: "No, a plain library" (the one shared place is then the one place the grammar does not hold).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 7.
- Reverse: take `isBrowserKindFile` out of `heldIn` in
  `packages/tooling/tool/cli/src/commands/Laws/BlockFiles.check.ts`.
