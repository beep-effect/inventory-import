---
type: History
title: "Step 15, regenerate pages before the merge commit"
description: The two Git hooks that stage the pages from the merged sources.
from: goals/merge-conflicts
---

The file driver runs while Git is still assembling the index. It defers generated pages. Once the automatic merge
has succeeded, the configured `pre-merge-commit` hook runs `bun run beep conflicts regenerate`. When Git stops for a
real conflict, it waits for the person to resolve and stage the sources. The `pre-commit` hook detects `MERGE_HEAD`
and runs the same command. No marker survives an abort. Both docs generators must succeed before the pages are staged.
Git snapshots its automatic merge tree before running the hook. When regeneration changes a staged page, the hook
stops the automatic commit. Run `git merge --continue` to commit the updated index. An up-to-date merge completes
directly. A failed generator stops the commit and reports the command to repair. Fast-forwards take the existing commit.

Run `bun run beep conflicts install` to update an existing clone. Configured hooks require Git 2.54+. On older Git
the installer reports the manual command. GitHub merges and `git merge-tree` do not run local commit hooks.
