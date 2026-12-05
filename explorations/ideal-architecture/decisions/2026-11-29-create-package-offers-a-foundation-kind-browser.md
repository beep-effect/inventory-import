---
type: Decision
title: "create-package offers a fifth foundation kind, browser, and the shared browser package is made with it"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.schema.ts
---

Raised by the dry run of 2026-11-29 on the decision that
[shared browser code lives in one foundation package](2026-11-29-shared-browser-code-lives-in-one-foundation-package.md).
`bun run beep create-package` cannot make that package: a foundation library's kind is one of `modeling`,
`primitive`, `testing` or `typing`, each with a tsconfig for Node and no browser lint, and its name is
`@beep/<name>`. A family or kind the command does not offer is Benjamin's to allow
(`docs/standards/new-packages.md`). Asked by dialog, the recommended option first. He chose the recommended option.

- Question: how is the package made?
- Answer: "A new foundation kind, browser (Recommended)": `create-package` learns a fifth foundation kind,
  `browser`: a tsconfig with the DOM types, the browser lint, and the folder `packages/foundation/browser/<name>`.
  The package is made by the command, and the command's slow test holds the new kind to the laws.
- Rationale: a made package passes the check with no edit by hand, as the standard asks. Rejected: "Made as a
  primitive, configured by hand"; "No new package after all" (two page runtimes stay installed, and the kit and the
  review region could not use `perKey`).
- The package also holds `perKey` ([the one way to key an atom](../../module-taxonomy/decisions/2026-11-29-perkey-is-the-one-way-to-key-an-atom.md)).
  Its name is the goal's to propose: `@beep/page` was the sketch.
- To check before it is built: the rich-telemetry goal's steps 1 and 6 touch the page runtime too.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: remove the kind from the command and its test.
