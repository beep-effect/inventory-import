---
type: History
title: "Step 16: orphaned package folders"
description: What an orphaned package folder is, how `bun run beep leftovers folders` finds and judges one, how git's configured hooks run it after a checkout and a merge, what was shown on real branch switches, and what was not run.
date: 2026-12-08
---

# Step 16, orphaned package folders

Git removes a package's tracked files when a checkout, a merge or a rebase takes the package away, and leaves the
ignored ones. On 2026-12-08 the clone's 235 worktrees held three such folders: `packages/foundation/modeling/identity-next`
in the primary clone and in one T3 worktree, and `packages/foundation/ui-system/data-table` in
`.claude/worktrees/data-table-slice-2`. `bun run beep purge` passes them over, since it walks the `package.json`
files. Nothing removed them, and an agent reading the tree met a folder that looked like a package.

Now `bun run beep leftovers folders` lists them, `--remove` deletes the ones that hold only build outputs, and git's
`post-checkout` and `post-merge` hooks run it for their own checkout. The nine decisions are
`2026-12-08-orphan-folders-*` in [the exploration's decisions](../../../explorations/ideal-architecture/decisions/).

## The row

`Leftover.schema.ts` gained a fourth kind, `OrphanFolder`, and a fourth target, `Folder` (the worktree and the
folder). `LeftoverSnapshot.schema.ts` gained `SeenFolder`: a folder under one of the root's `workspaces` globs in
which git tracks no file, with every path in it that is no build output and inside none. The verdicts are the two
there were.

## How one is found

For each worktree the host reads the `workspaces` globs of that worktree's own `package.json` and lists the folders
each names; a `*` is every folder but a hidden one and `node_modules`. A folder with a `package.json` of its own is a
package and is dropped before git is asked. `git ls-files` is run once for the rest, and a folder with a tracked file
under it is dropped. Each folder left is walked without following a link: a path that is one of purge's outputs
(`PurgeOutputs.data.ts`, now shared with `purge`) is passed over whole, and every other file is held.

The rules judge with no further read. A folder that holds a `package.json` anywhere is a package being written and
is no leftover. One inside another is the outer one's. A folder that holds anything is kept, with the first three
things it holds; one a process works in or names is kept; any other is removable.

In a checkout with no such folder, no `git` runs: the listing costs the directory reads and one `package.json` test a
package.

## The hooks

`bun run beep conflicts install`, which `bun install` runs, writes two of git's configured hooks beside the two it
had: `hook.beep-orphan-folders-checkout` on `post-checkout` and `hook.beep-orphan-folders-merge` on `post-merge`.
Their command does nothing where `node_modules` is missing or `PurgeOutputs.data.ts` is absent, then runs
`leftovers folders --hook --remove`, and ends in `|| true`. `--hook` reads the checkout the command runs in alone
and prints no table: `REMOVED <folder>` for each folder deleted and `KEPT <folder>: <why>` for each kept, on
standard error.

Lefthook was [chosen first and turned down](../../../explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-gits-configured-hooks-run-the-clean-up.md):
its installed hook exits 1 in a worktree with nothing installed, and git gives that exit code to `git worktree add`.

Before a removal the host reads the worktree again and deletes the folder only while git still tracks nothing in it
and it holds only build outputs.

## What was run

On the workstation, in the worktree `.claude/worktrees/orphan-folders`, Git 2.56.1:

| Case | What was done | What was read |
| --- | --- | --- |
| Listing, every worktree | `leftovers folders` | the three folders of the census, each `on request`; 1.8 s |
| Checkout takes a package away | a branch with a package `zz-proof`, build outputs written into it, `git checkout` of the branch without it | `REMOVED .../zz-proof: an orphaned package folder of build outputs`; the folder gone; exit 0 |
| It holds a local database | the same with `.data/local.sqlite` beside `.turbo` | `KEPT .../zz-proof: holds more than build outputs: .data/local.sqlite`; both files still there; exit 0 |
| Merge takes a package away | a fast-forward merge of a branch that deletes the package | `REMOVED` after the merge; the folder gone; exit 0 |
| Nothing installed | `git worktree add` of a new worktree, then `git checkout` in it | both exit 0, nothing printed |
| A commit without the command | the hook's command in the primary clone, installed, on a commit before this step | exit 0, nothing printed |
| The hook's run, nothing to do | `leftovers folders --hook --remove` | exit 0 in 0.18 s |

Not run: the tests added to `test/Leftovers.test.ts` (hosted CI runs them; they type-check), and a rebase. The three
folders of the census are still on disk: the hooks act in a checkout once it holds this step, and
`bun run beep leftovers folders --remove` takes them by hand.
