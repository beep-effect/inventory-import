---
type: Decision
title: "create-package writes a new module's data file, so the shell passes module-folders untouched"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts#moduleData
---

[create-package names the first module of a new web or review package](2026-11-30-create-package-names-a-new-module-packages-first-module.md).
Built that way, the shell listed its module and put the identity test in `test/<Module>/`, and `laws
module-folders` still refused one sentence: a listed module whose `src/<Module>/` holds no file. No decision said
which file a module starts with, so the slow create-package test set that sentence aside. Asked by dialog for step 6
of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), the recommended option first. He chose the recommended
option.

- Question: what does the shell hold, so that a package made by the command passes the law with no edit by hand?
- Answer: "Write <Module>.data.ts (Recommended)": the shell writes `src/<Module>/<Module>.data.ts`, holding the
  module's name as a constant. The slow test's set-aside goes, and a new web or review package passes
  `bun run check` untouched.
- Rationale: a data file is the smallest file of a kind both the web and the review layer hold, and it invents no
  UI. A trial run passed all 28 laws of the slow test and each package's `check`, `lint` and `test`. Rejected: "A
  test is enough for the law" (the merged law loosens: a module can be listed with no code); "Write an empty
  component" (the command invents UI, and `component-names` and `props-types` read it); "Leave it failing" (the
  shell fails until its first file is written, which the first decision chose against).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, the create-package pull request.
- Reverse: take the file out of the shell and choose one of the rejected options.
