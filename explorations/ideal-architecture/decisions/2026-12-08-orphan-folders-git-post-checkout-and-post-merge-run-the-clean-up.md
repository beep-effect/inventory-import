---
type: Decision
title: "Git's post-checkout and post-merge hooks run the orphaned-folder clean-up"
date: 2026-12-08
state: superseded
chose: benjamin
asked: dialog
options:
  - "Git post-checkout and post-merge"
  - "Claude SessionStart hook"
  - "Inside bun install"
  - "Both git hooks and SessionStart"
recommended: "Git post-checkout and post-merge"
answer: "Git post-checkout and post-merge"
decides: goals/check-footprint#16
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-gits-configured-hooks-run-the-clean-up"
---

I chose what runs the clean-up of
[orphaned package folders](2026-12-08-orphan-folders-a-stale-folder-is-an-orphaned-package-folder.md) without anyone
remembering it: Lefthook jobs on git's `post-checkout` and `post-merge`, beside the `pre-commit` and `pre-push` jobs
of `lefthook.yml`. The agent recommended the same.

Those are the events that make an orphan, and they fire in every worktree, for every harness and for a checkout made
in WebStorm. The cost is one `git ls-files` a checkout. The hook never refuses anything: git runs both after the work
is done.

Turned down: a Claude `SessionStart` hook, which covers Claude Code only; the root `prepare` line of `bun install`,
which a plain branch switch does not run; and both git hooks and `SessionStart`, two places to keep for a small gain.

To reverse: remove the two jobs from `lefthook.yml`; the command stays and is run by hand.
