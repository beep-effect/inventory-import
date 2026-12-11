---
type: Decision
title: "a slice's web package has module folders, named for what the person sees"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/moduleFoldersCode.ts
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. Counted that day:
`packages/catalog/web/src` is 27 files at the top and 33 under `internal/`, while `packages/catalog/domain/src` has
module folders (`Import/`, `Item/`, `Draft/` ...). Of the 71 source files of the two slice web packages, 45 belong to
exactly one module of their domain; the other 26 are package-wide files and the files of the import flow (`Upload.*`,
`ReviewStep`, `ResultStep`, `ReviewDraft.atoms`, `Imports.atoms`), which cut across `Import`, `Staging`, `Draft` and
`Confirm`. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: should the slice web packages get module folders, and named for what?
- Answer: "Named for what the person sees (Recommended)": one folder for each thing on screen (`Upload/`, `Match/`,
  `Review/`, `Result/`, `Items/`, `Notices/`). Each holds its screen, components, atoms, rules and values, laid out
  as a module of the domain is (`<Module>/<Stem>.<kind>.ts`, `<Module>/values/<Name>.value.ts`). Where a module of
  the domain and a thing on screen are the same thing, the name is reused. Every file falls into exactly one folder.
- Rationale: a flow's step is one thing to the person and several aggregates to the domain, so the screen's own
  names partition the files and the domain's do not. Rejected: "Mirror the domain's module names" (26 of the 71
  files need a ruling each, and the import's steps would be split by aggregate); "Stay flat" (the 33 internal files
  still need a home, and nothing checks that a stem groups what it says).
- Settled the same day:
  [the review region and the app get module folders, the client and the kit stay flat](2026-11-29-review-and-the-app-get-module-folders-the-client-and-the-kit-stay-flat.md).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: move each module's files back to `src/` and drop the folders.
