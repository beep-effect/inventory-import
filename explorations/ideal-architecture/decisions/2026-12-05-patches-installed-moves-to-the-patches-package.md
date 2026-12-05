---
type: Decision
title: "patches:installed moves to the patches package, so a new law no longer gives every task a new hash"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Move to @inventory/patches"
  - "Keep it in the CLI"
recommended: "Move to @inventory/patches"
answer: "Move to @inventory/patches"
decides: goals/check-footprint#6
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-the-laws-turbo-tasks-move-to-the-tooling-package#patches:installed among the tasks in the tooling package"
governs:
  - packages/tooling/tool/cli/test/TurboCache.test.ts
---

Raised by [goals/check-footprint](../../../goals/check-footprint/PLAN.md), step 6, when the lane counted what every
task hangs from. I was asked by dialog on 2026-12-05, with the recommended option first; I chose it, and the agent
recommended the same.

- Question: should the `patches:installed` turbo task move from the CLI (`@beep/repo-cli`) to `@inventory/patches`?
- Answer: "Move to @inventory/patches". The task becomes `@inventory/patches#patches:installed`, run by
  `beep-cli patches installed` from the patches folder, with the patch files and the root `package.json` as its
  inputs. Every task that waited for `@beep/repo-cli#patches:installed` waits for it instead, and the patches law
  names it as the task every run waits for. The laws stay in the tooling package.
- Why: every task waits for this one, and turbo always puts a package's own `package.json` and `turbo.json` into its
  tasks' hashes. In the CLI, every new law (an edit to the CLI's `turbo.json`) gave every task a new hash: 0 of 303
  kept. Moved, as a probe, the same edit kept 294 of 303, and an edit to a patch or the root `package.json` still
  changed all 303 ([the lane's note](../../../goals/check-footprint/history/2026-12-05-what-every-task-hangs-from.md)).
- Rejected: keeping it in the CLI, where about 33 merges a week give every task a new hash for no change to what
  is installed.
