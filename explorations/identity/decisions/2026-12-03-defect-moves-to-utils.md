---
type: Decision
title: "defect moves to @beep/utils when the vendored identity package is deleted"
date: 2026-12-03
state: answered
---

Raised by the review of the draft goal: `defect`, the foundation kit's one `throw`, is
`packages/foundation/modeling/identity/src/Defect.ts`, which the close deletes, and the no-throw law names that
path (`kitDefectFile` in `Laws/Throw.check.ts`). Its seven importers are all vendored: three files of
`@beep/schema` (`LiteralKit.schema.ts`, `LiteralKit/internal/builders.ts`,
`SchemaUtils/internal/staticDescriptors.ts`) and four of `@beep/utils` (`Struct.ts`, `Path.ts`, `Number.ts`,
`NodeUrl.ts`). The draft said only "where its seven callers are". He was asked by dialog, with the recommended
option first, and chose it.

- Question: where does `defect` live once the vendored identity package is gone?
- Answer: "@beep/utils (Recommended)". A `local` file `src/Defect.ts` in the vendored `@beep/utils`, offered as
  `@beep/utils/Defect`. The seven importers are re-pointed by recorded source patches, and the no-throw law's
  exception names the new path.
- Rationale: `@beep/schema` already depends on `@beep/utils`, so there is no cycle, and the new identity package
  stays one file about naming. The exception is the same one: one `throw`, the same callers. Three of the seven
  importers call no composer, so the patched files number 16, not the 13 that
  [the vendored schema and utils are patched in the sync](2026-12-03-the-vendored-schema-and-utils-are-patched-in-the-sync.md)
  counted. Rejected: "The new identity package" (a second file there unrelated to naming, and both kit packages
  depending on identity only for it) and "A package of its own" (one more package for one function).
- Reverse: keep `Defect.ts` in the identity package and drop the seven patches.
