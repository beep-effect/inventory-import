---
type: Decision
title: "a slice's web package opens seven kinds, those the app reads: screen, component, atoms, runtime, rules, data and state"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/patternKeysCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
  - packages/tooling/tool/cli/test/Kinds.test.ts
---

Left open by [a UI package exports one pattern key per kind](2026-11-29-a-ui-package-exports-one-pattern-key-per-kind.md)
("which kinds each layer opens") and met by the pilot of the goal `ui-grammar`, which adds the first pattern keys to
`packages/catalog/web`. A pattern key opens every file of its kind in the package: `"./*.component"` opens all its
component files to the app. Counted by the dry run
([research 05](../../module-taxonomy/research/05-catalog-web-placed.md), step 13): the app reads of
`packages/catalog/web` screens, components, atoms, the runtime, rules, data and one state file (for a test). Asked by
dialog, the recommended option first. He chose the recommended option.

- Question: which kinds may a slice's web package open?
- Answer: "Those the app reads today (Recommended)": `screen`, `component`, `atoms`, `runtime`, `rules`, `data` and
  `state` may be opened. `value`, `browser`, `hook`, `main` and `form` stay closed. A key is added only when
  something outside the package reads a file of that kind, so the pilot adds `component`, and `atoms` only if the
  app reads the notices' atoms. The registry's `exportedBy` says the list, and the law holds it.
- Rationale: what is open is what is read, and "private means not exported" keeps a meaning a law can check.
  Rejected: "Screens, components, atoms, runtime" (the app's reads of the package's rules, data and the one state
  file would each have to move or be asked of him); "Every kind the layer holds" (nothing stops a value or a browser
  helper being read from the app).
- Not settled here: what the review region, the client, the kit and the app's web folder open. Each is asked at its
  package's step.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 3 (the registry's rows) and step 6 (the
  law that reads them for a web package).
- Reverse: take `web` out of the `exportedBy` of a row, and the keys of that kind out of the package.
