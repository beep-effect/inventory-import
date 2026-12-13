---
type: Decision
title: "every test of a package with module folders sits in a module's folder"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/moduleFoldersCode.ts
---

Under [four smaller conventions](2026-11-29-four-smaller-conventions-join-the-ui-grammar.md) a test sits in
`test/<Module>/` beside the module it tests. Step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) met the
case the convention does not name: a test that drives a file at the package root, or several modules at once
(`packages/catalog/web/test/LazyScreen.test.ts`, `test/reviewParity.test.ts`). Counted on 2026-11-30: 88 tests sit
flat in `test/` (catalog-web 57, the app 14, review 13, access-web 4). Asked by dialog, the recommended option
first. He chose the recommended option.

- Question: where does such a test sit?
- Answer: "In a module's folder, always (Recommended)": every test sits in `test/<Module>/` of the module whose
  screen it drives; a test of a root file goes with the module that reads it. The `module-folders` law owns the rule
  and reads the path alone. All 88 start in its ledger and move in their package's step.
- Rationale: one rule with no second place to look. Rejected: "A folder named for the context" (`test/Catalog/`
  for the tests of root files and of the whole package); "The test root, if it imports no module" (the law would
  have to read each test's imports).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `module-folders`.
- Reverse: allow a context folder or the test root in the law; no test moves back.
