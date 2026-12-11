---
type: Decision
title: "a hand-on of a web state file counts as a named pick"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/stateFilesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/BlockFiles.check.ts
---

[A web state file has one shape](2026-11-29-a-web-state-file-has-one-shape.md) and is read whole, as
`import * as UploadState from "./Upload.state.ts"`, which
[is a law from step 6](2026-11-30-the-web-state-shape-is-a-law-from-step-6.md): the rule `state` of `laws
block-files` refuses a named import of one. A file can also hand a state file's names on,
`export { X } from "./Upload.state.ts"` or `export * from "./Upload.state.ts"`, and no decision said whether that
counts. One exists (`Upload.atoms.ts`), and no `export *`. Asked by dialog for step 6 of
[goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), the recommended option first. He chose the recommended
option.

- Question: does a hand-on of a web state file count as a place the law refuses, like a named import?
- Answer: "Yes, count both (Recommended)": `export { X } from` and `export * from` a state file are each a line of
  the rule `state`, with the line to write (`export * as UploadState from`). The one hand-on of today is in the
  ledger.
- Rationale: each hands the file's names on under another path, which is what reading whole forbids; a barrel would
  let its readers pick names freely with nothing counted. Rejected: "Only export { X } from" (`export *` left to
  review); "Imports only" (the ledger falls by one and a hand-on stays free).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `block-files-state`.
- Reverse: read imports only; the ledger's line for `Upload.atoms.ts` falls by one.
