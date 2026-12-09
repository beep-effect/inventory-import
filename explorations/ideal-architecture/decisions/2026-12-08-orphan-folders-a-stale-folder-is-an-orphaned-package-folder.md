---
type: Decision
title: "A stale folder is an orphaned package folder"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Orphaned package folders"
  - "Orphans plus merged worktrees"
  - "Any untracked-only folder"
recommended: "Orphaned package folders"
answer: "Orphaned package folders"
decides: goals/check-footprint#16
---

I chose what the automatic clean-up counts as a stale folder: an orphaned package folder, which is a folder under one
of the root `workspaces` globs that holds no tracked file and no `package.json`. The agent recommended the same.

Git removes a package's tracked files when a checkout, merge or rebase takes the package away, and leaves the ignored
ones. On the day of the choice the primary clone had one such folder, `packages/foundation/modeling/identity-next`:
0 tracked files and 252K of `.turbo`, `node_modules`, `.data/docs` and generated tests. `bun run beep purge` passes it
over, since it walks the `package.json` files.

Merged worktrees keep
[their own rule](2026-12-05-check-footprint-merged-worktrees-quiet-for-two-hours.md): removed on request, named one by
one.

Turned down: adding merged worktrees, which would replace that rule for the 235 worktrees of this clone, and every
folder holding only ignored files, which would also catch `.scratch` and local-data folders that are meant to be
there.

To reverse: a new decision that widens the kind, and a wider rule in the leftovers rules.
