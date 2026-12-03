---
type: Decision
title: "catalog-web's package-wide files live in Catalog/"
date: 2026-12-03
state: answered
---

Step 12 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) empties catalog-web's root of all but the context's
own files. The decision of 2026-11-30 on the root says `LazyScreen.atoms.ts` and `NewerVersion.screen.tsx` need a
module and names none. Four files are package-wide (`LazyScreen.atoms.ts`, `NewerVersion.screen.tsx`,
`internal/result.ts`, `Forms.runtime.ts`), with 14 importing files; for example the module-folders ledger line
`"packages/catalog/web/src/LazyScreen.atoms.ts": 1`. Asked by dialog on 2026-12-03, the recommended option first;
the recommended option was chosen.

- Question: which module folder holds catalog-web's package-wide files?
- Answer: "Catalog/ (Recommended)".
- Rationale: it is named for the context, as step 11 made `Access/` in access-web for `AccessForms.runtime.ts` and
  `PageContext.runtime.ts`. The root keeps only `Catalog.runtime.ts` and `Catalog.data.ts`. Rejected: "Page/" (says
  what the files do, but breaks the naming step 11 used); "Drawn.rules to the client" (access-web could reuse it, but
  the step would reach into another package and its laws).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 12, the pull request for Notices and
  Catalog/.
- Reverse: rename the folder and change its import lines. Nothing stored or shown changes.
