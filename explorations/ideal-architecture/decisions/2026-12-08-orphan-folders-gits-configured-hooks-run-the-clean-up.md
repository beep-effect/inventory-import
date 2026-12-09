---
type: Decision
title: "Git's configured hooks run the orphaned-folder clean-up, not Lefthook"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Git's configured hooks"
  - "Lefthook, with a guarded launcher"
  - "No hook; run it from bun install"
recommended: "Git's configured hooks"
answer: "Git's configured hooks"
decides: goals/check-footprint#16
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-08-orphan-folders-git-post-checkout-and-post-merge-run-the-clean-up"
---

I chose how git's `post-checkout` and `post-merge` hooks are registered for the clean-up of
[orphaned package folders](2026-12-08-orphan-folders-a-stale-folder-is-an-orphaned-package-folder.md): as git's own
configured hooks, `hook.beep-orphan-folders-checkout` and `hook.beep-orphan-folders-merge`, which
`bun run beep conflicts install` writes beside `hook.beep-merge-pages` and `hook.beep-resolved-pages`. The events
stay the ones I chose first. The agent recommended the same.

The Lefthook jobs I chose first would have broken `git worktree add`. Lefthook's installed hook runs
`bun run --silent lefthook`, which exits 1 in a worktree with nothing installed, and git gives a `post-checkout`
hook's exit code to `git checkout` and `git worktree add`: both exited 1 in a scratch repository, on Git 2.56.1. The
configured hook's command does nothing where `node_modules` is missing or the command's files are absent, and ends
in `|| true`. It also prints no Lefthook box on each checkout.

Turned down: keeping Lefthook with an inline `sh -c` launcher that passes for `post-*` hooks, a line the
commands-only law may refuse and one whose fault would reach `pre-commit` and `pre-push`; and running the clean-up
from `bun install` with no hook, which a plain branch switch does not run.

To reverse: remove the four `hook.beep-orphan-folders-*` values from the registration in `Driver.task.ts` and from
the clone's git configuration.
