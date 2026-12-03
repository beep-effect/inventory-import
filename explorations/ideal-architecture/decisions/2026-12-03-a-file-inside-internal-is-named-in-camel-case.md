---
type: Decision
title: "a file inside internal/ is named in camelCase"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

Of our 167 internal files 153 are camelCase. Outside the UI packages 6 are not: `TestAccounts.ts`, `Described.ts`,
`Secret.ts`, `ApiSegment.schema.ts`, `Deployment.config.ts`, `ProcessResult.schema.ts`.

- Question: what may a file inside `internal/` be named?
- Answer: "camelCase, as Effect (Recommended)". One camelCase file for what it serves, with no kind ending and no
  `index.ts`. The 6 are renamed in the fix lanes; their identity strings stay as they are.
- Rationale: the name then says the file is private, and the kind grammar stays the mark of a public module.
  Rejected: "Kind endings as everywhere" (about 150 files would need a kind and a new name) and "No rule".
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md), steps 6 to 10 for the renames, step 13
  for the refusal (`laws internals`, rule `internal-name`). A UI package's `internal/` holds `identity.ts` alone,
  by its own decision, and catalog-web's files move with goals/ui-grammar's step 12.
- Reverse: let the law count the forms again and refuse nothing.
