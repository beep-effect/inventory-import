---
type: Decision
title: "The merge queue is switched on after the move"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "After #887, I deploy"
  - "Wait until goals finish"
  - "Write it, hold the deploy"
recommended: "After #887, I deploy"
answer: "After #887, I deploy"
---

**Now that the repository has moved to beep-effect, when should we turn on the merge queue for `main`?** On 2026-12-03 the agent asked me by dialog. The options were "After #887, I deploy (Recommended)", "Wait until goals finish" and "Write it, hold the deploy". My answer was "After #887, I deploy". I chose; the agent recommended the same.

I [chose a merge queue](2026-11-30-a-merge-queue-keeps-main-green.md) so CI checks a pull request together with the ones ahead of it. I [put it off until the repository moved](2026-11-30-the-merge-queue-waits-for-the-move-to-beep-effect.md). [The move is done](2026-12-03-the-repository-moved-to-beep-effect.md), and #887 put the new owner in the GitHub stack.

This pull request adds the queue to the stack's ruleset for `main` and tests that it uses merge commits. The admin bypass stays until my goals are done. We use `bun run beep pr merge` to merge this change through the gate and for subsequent merges until I deploy. Deploying the GitHub stack is mine. That deploy switches the queue on at GitHub.
