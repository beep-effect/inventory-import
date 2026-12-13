---
type: Decision
title: "the kit's house files get pattern keys; the vendored files keep their keys, names and bodies but for two named changes"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/patternKeysCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiPackages.ts
  - packages/tooling/tool/cli/test/Exports.test.ts
  - packages/tooling/tool/cli/test/UiPackages.test.ts
---

Raised by the dry run of 2026-11-29 on the decision that a UI package exports one pattern key per kind. Found in
`@inventory/ui`: `laws exports` refuses any wildcard key in the kit, by the "ui-packages brief" decision of
2026-11-18; the kit also exports two stylesheets and a test helper (`./StorageTwin`), which are no kind; four
vendored files import house modules of the kit on 7 lines (`sonner.tsx` reads `Theme`; `use-data-table.ts` reads
`Json`, `PageRuntime` and `Route`); six files inside the vendored folders are wholly house-written
(`data-table-records`, `data-table-cards`, `data-table-state`, `data-grid-state` and two more); and step 7 of the
forms goal deletes the vendored `form.tsx`. `packages/catalog/web` and `packages/review` also export test fixtures
the CLI and the app's tests read. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: how does the kit export, and what may change in its vendored folders?
- Answer: "Pattern keys for house files, vendored as they are (Recommended)": the kit's house files get pattern
  keys like every UI package. The 113 vendored files keep their exact keys, names and bodies, with two allowed
  changes: an import line that names a house key follows the rename, recorded as a local change the way 55 of them
  already are, and a deletion another goal decided. The stylesheets, the test helper and the test fixtures of
  `packages/catalog/web` and `packages/review` stay exact keys, named in the law as exceptions. The six
  house-written files inside the vendored folders stay there, exempt by path.
- Rationale: one rule for house code in every UI package, and an update of a vendored component is still compared
  file by file. Rejected: "Also move the six house files out" (more vendored import lines change); "The kit keeps
  exact keys throughout" (the one UI package whose map is edited by hand).
- Changes: the "ui-packages brief" decision of 2026-11-18, for the kit's house files only.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: write the house files' exact keys again.
