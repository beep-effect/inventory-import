---
type: Plan
title: "architectural-boundaries, plan"
description: The steps of the architectural-boundaries goal, what each returns and waits on.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`. A lane
writes what it measured in `history/<date>-<lane>.md` and links it from its status cell.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | The forbidden names of a workspace as a pure function of the law, from `allowed` and the workspaces' kinds, with tests on the law's fixtures | the one computation every generated file comes from | nothing | doing |
| 2 | The write mode on the first slice: the catalog domain (no config) and the catalog web (the atoms profile), each file the union of what it inherits and the boundary group; report 03's probe and the atoms restriction proved in their lint | a forbidden named import underlined in two real workspaces | step 1 | doing |
| 3 | Every linted workspace written, vendored ones left alone, `create-package` emitting the `extends` line, and the law refusing a missing, changed or extra file | the editor feedback everywhere; CI never on a stale file | step 2 | doing |
| 4 | The trigger after a manifest edit, as Benjamin [chose](../../explorations/architectural-boundaries/decisions/2026-12-05-what-regenerates-the-boundary-overrides.md): `bun install` ends by running the write mode, and the pre-commit hook runs it when a `package.json` is staged and adds what it wrote | the editor right again without asking | step 3 | doing ([history](history/2026-12-05-trigger.md)) |

## Blocker

None. The [brief](../../explorations/architectural-boundaries/BRIEF.md) is signed and the trigger is chosen. Step 1 is built on the branch `architectural-boundaries/forbidden-names`, which starts from the packet's unmerged branch.

## Choices made along the way

- **Inherited patterns are written out again** (step 2). A later `extends` replaces `no-restricted-imports`'s options,
  so each generated file holds the paths and patterns its workspace inherits beside the boundary group, and the law
  calls it stale when a profile changes.
- **The staleness check lives beside the write mode** (step 3), not in `Boundaries.check.ts`, which the write mode
  imports. `laws boundaries` prints both, and `boundaries:check` now hashes every Oxlint config.
- **Two file-scoped overrides keep their own rule.** `packages/review` (its tests) and
  `packages/foundation/ui-system/form` (`Form.component.tsx`) restate the atoms rule in an `overrides` entry, which
  replaces the generated group for those files alone. The law still covers them; the editor does not underline a
  forbidden workspace there.
- **`create-package` needs nothing of its own.** It ends with `bun install`, which step 4 makes write the new
  workspace's restriction; until then the law names the missing file and the command.
- **The install writes nothing on CI** (step 4). `bun install` runs the write mode with `--installed`, which does
  nothing where `CI` is set, so CI checks what was committed rather than what its own install wrote; and a refusal
  is said without failing an install. The pre-commit hook runs it with `--stage` when a staged file is a
  `package.json`, and never refuses a commit, as lint-fix does not.
