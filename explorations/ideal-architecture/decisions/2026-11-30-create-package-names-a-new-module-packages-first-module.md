---
type: Decision
title: "create-package names the first module of a new web or review package"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/test/CreatePackage.slow.test.ts
  - packages/tooling/tool/cli/test/CreatePackageCommand.test.ts
  - packages/tooling/tool/cli/test/CreatePackage.test.ts
---

A package with module folders
[lists its modules](../../module-taxonomy/decisions/2026-11-29-a-web-package-has-module-folders-named-for-what-the-person-sees.md),
and [every test of such a package sits in a module's folder](../../module-taxonomy/decisions/2026-11-30-every-test-of-a-module-package-sits-in-a-modules-folder.md).
`laws module-folders` holds both. `bun run beep create-package` wrote a web or review shell with no `beep.modules`
in its `package.json` and with its one test at `test/Identity.test.ts`, so a package made by the command failed
`bun run check` until it was edited by hand. Asked by dialog for step 6 of
[goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), the recommended option first. He chose the recommended
option.

- Question: how does create-package write the shell of a web or review package, so that it passes the law?
- Answer: "Name a first module (Recommended)": the command takes the first module's name for a web or review
  package, writes `"modules": ["<Module>"]` and puts the identity test at `test/<Module>/Identity.test.ts`.
  `laws module-folders` joins the laws the slow create-package test runs.
- Rationale: a new package passes as the two decisions read, with no exception in the law, and the person who makes
  the package says what it shows first. It costs one more argument for those packages. Rejected: "Empty list, test
  at the root" (`"modules": []` and a named exception for a package's own `test/Identity.test.ts`: an exception to
  the decision on tests) and "Unread until it lists one" (a shell passes untouched, but a package that never lists
  a module is never read).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, after `module-folders`.
- Reverse: take the argument off the command and choose one of the rejected options; the law's sentence for a
  missing list stays.
