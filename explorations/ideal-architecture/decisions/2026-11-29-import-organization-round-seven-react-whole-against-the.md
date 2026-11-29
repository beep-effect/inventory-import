---
type: Decision
title: "import organization, round seven: React whole against the atoms rule, and IM-6's reach"
date: 2026-11-29
state: answered
---

Question: pull request 1's `--write` made 111 React imports whole (IM-7), and the atoms rule refused every one:
`.oxlintrc.atoms.jsonc` (goals/atoms, A1) refuses `import * as React from "react"` in the app, `client`, `review`,
`ui` and the two web packages, so that `React.useEffect` cannot pass the hook ban. Which rule gives way? And IM-6,
run as written, also refused 33 paths to files no package owns: 30 of the ontology package reading
`explorations/erp-ontology` as text (`?raw`), one of catalog-domain reading `docs/verify.md`, and two tooling tests
importing the root's `vitest.shared.ts`. Does IM-6 refuse those?
Answer: I chose each; the agent recommended the same each time.

- React is imported whole everywhere, and the hook ban moves from the import to the use: `no-restricted-properties`
  in `.oxlintrc.atoms.jsonc` refuses `React.useEffect`, `React.useState` and the rest, and a hook taken out of
  `React` by destructuring; `laws imports` holds the one name, so `React` cannot be renamed past it. The kit's kept
  `useContext` calls say why on the line above each use, as they did inside the import. Rejected: React by name where
  the atoms rule reads, which leaves two ways to write one import; IM-7 for react-dom alone.
- IM-6 refuses a relative path into another workspace; a file no package owns (the root's configuration, `docs/`,
  `explorations/`) has no name to be imported by and keeps its path. The three paths into a package go: the gallery
  imports `@inventory/review/fixtures/*`, and catalog-web's test of review's column sizing moves to review's
  `ReviewLayout.test.ts`. Rejected: moving the ontology's fixtures out of the exploration that owns them; allowing
  `?raw` alone, which would need a package for the root's vitest configuration.

Reverse: React, the atoms rule's `importNames` back and IM-7 for react-dom alone. IM-6, refuse every path out of a
package, after moving what it reaches.
