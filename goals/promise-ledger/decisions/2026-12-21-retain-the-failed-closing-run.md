---
type: Decision
title: Retain the failed closing run and gate the new pull request
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options: ["Accept only the historical merge gap", "Keep the original gate requirement unchanged"]
recommended: "Accept only the historical merge gap"
answer: "Accept only the historical merge gap"
---

I accept only the gap in the original merge gate for [PR #354](https://github.com/beep-effect/inventory-import/pull/354).
The agent recommended the same. Keep the [failed run](../history/2026-12-21-closing-evidence.md)
visible, including the two deployment workflow assertions that failed after the merge.

Require both `bun run check` and `bun run check:full` to pass on current main.
The new closing pull request must pass the merge gate.
