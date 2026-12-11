---
type: Decision
title: "a UI package exports one pattern key for each kind it opens, as a domain and a contract do"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/patternKeysCode.ts
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. Counted that day: the export keys
of the UI packages are written by hand. `packages/catalog/web` has 31, among them `./UploadMachine` for
`Upload.state.ts` and `./Keys` for `Catalog.data.ts`; nine open a file under `internal/` and two a file under
`test/`. The client has `./Api` and `./MemberAtoms` for two `.atoms.ts` files. A domain and a contract export one
pattern key per kind (`"./*.value": "./src/*.value.ts"`, module-taxonomy decision 25b). About 520 import lines read
the UI packages. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: how does a UI package name what it exports?
- Answer: "One pattern key per kind, as the domain (Recommended)": an import reads
  `@inventory/catalog-web/Items/ItemsPage.screen`. A package opens kinds, not files: the registry says which kinds a
  layer opens and which stay private.
- Rationale: one rule in every package, no map to edit when a file is added, and no hand-made name that can drift
  from its file. Rejected: "Exact keys equal to the file's path" (the map is edited for every public file, and the
  import does not show the kind); "Keep hand-named keys".
- Changes: the "file naming" decision of 2026-11-18 ("public paths name the concept only; exact exports"), for the
  UI packages; it extends module-taxonomy decision 25b, which was for the domain and contract packages only.
- Unchanged: the 113 exact keys of the vendored kit (`ui/src/components`, `ui/src/hooks`), checked by
  `laws exports`.
- The kit's own ruling:
  [house files get pattern keys, the vendored files stay](2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay.md).
- Not proven yet: the registry's pattern key writes a `.ts` target, and a `.tsx` target has not been tried in the
  type-check, Vite or the tests. The goal's pilot proves it before anything is renamed in bulk.
- Left open: which kinds each layer opens. That is part of the registry's batch for the UI rows (decision 17).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md). The import lines change once, by a command.
- Reverse: write exact keys again.
