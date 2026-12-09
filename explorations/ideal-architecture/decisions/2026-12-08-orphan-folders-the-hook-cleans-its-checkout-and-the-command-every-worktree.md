---
type: Decision
title: "The hook cleans its own checkout, and the command by hand reaches every worktree"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Hook: own checkout; command: all"
  - "Own checkout only, always"
  - "Hook sweeps every worktree"
recommended: "Hook: own checkout; command: all"
answer: "Hook: own checkout; command: all"
decides: goals/check-footprint#16
---

I chose how far `bun run beep leftovers folders` reaches. The git hook cleans only the checkout it fired in. Run by
hand, the command lists the orphaned package folders of every worktree of the clone, and `--remove` takes the
removable ones in all of them, each still
[passed over while a process works in it](2026-12-08-orphan-folders-no-wait-but-never-under-a-working-process.md).
The agent recommended the same.

On the day of the choice the 235 worktrees held three orphans: `packages/foundation/modeling/identity-next` in the
primary clone and in one T3 worktree, and `packages/foundation/ui-system/data-table` in
`.claude/worktrees/data-table-slice-2`. One run by hand clears them.

Turned down: the checkout it runs in only, which leaves an idle worktree its orphan, and a hook that sweeps every
worktree, which costs a `git ls-files` a worktree on every branch switch.

To reverse: drop the walk over the worktrees from the command.
