---
type: Decision
title: "only the context's own files sit at the root of a package with module folders"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/moduleFoldersCode.ts
---

Left open by [a web package has module folders named for what the person sees](2026-11-29-a-web-package-has-module-folders-named-for-what-the-person-sees.md)
and met by step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), whose `module-folders` law must read
which files may sit beside the module folders. Counted on 2026-11-30: the roots hold 29 files in
`packages/catalog/web`, 8 in `packages/access/web`, 10 in `packages/review` and 6 in the app's `src/web`, which
also has `lib/` (14), `components/` (5) and `pages/` (4). A free root was not offered: the decision above says every
file falls into exactly one folder. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: which source files may sit at the root of `src` beside the module folders?
- Answer: "Only the context's own files (Recommended)": a root file's stem is the package's context
  (`Catalog.runtime.ts`, `Catalog.data.ts`, `Access.runtime.ts`), plus the app's entry (`web.main.tsx`,
  `index.css`). Everything else goes into a module. About 70 files start in the law's ledger (catalog 27, access 6,
  review 10, the app 27); `LazyScreen.atoms.ts` and `NewerVersion.screen.tsx` need a module.
- Rationale: it is the domain's rule, and a law reads it from the name alone. Rejected: "The package lists its root
  files" in its `package.json` (about 68 in the ledger; every new root file is a line, and the list can grow).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `module-folders`; the files move in
  their package's step.
- Reverse: let a package name root files beside its modules; the law reads the list.
