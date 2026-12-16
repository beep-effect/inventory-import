---
type: Decision
title: "The safe-fixes sweep carries the return types test-bodies leaves out, written by hand"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Add the 49 types by hand"
  - "Leave test-bodies out"
  - "Take the fix out of the safe set"
recommended: "Add the 49 types by hand"
answer: "Add the 49 types by hand"
decides: goals/safe-fixes
---

# The safe-fixes sweep carries the return types `test-bodies` leaves out, written by hand

## Question

The first sweep of the safe fixes (`bun run beep lint sweep`) failed the root laws. The `test-bodies` fix rewrites a
test body to `Effect.fnUntraced(function* () {…})` and states no return type, and the `fn-return` law refuses a
generator without one: 49 places in 14 test files. The types cannot be read from the syntax the fix sees. A sweep is
the command's output alone (`docs/standards/sweeps.md`), so how does this one land?

## Answer

Benjamin chose "Add the 49 types by hand"; the agent recommended the same (dialog, 2026-12-09).

## Options

- **Add the 49 types by hand.** The sweep's branch holds two commits: the command's output, then the
  `Effect.fn.Return<…>` types written by hand. The pull request says so. The `test-bodies` ledger empties.
- **Leave `test-bodies` out.** The sweep lands the other fixes; the 64 listed places stay in the ledger and the goal's
  ledger criterion is met only in part.
- **Take the fix out of the safe set.** `test-bodies` stops being a safe fix until it can write the type; the hook and
  `lint:fix` no longer apply it.

Recommended: the first. The ledger empties now, and the exception is one pull request that names it.

## What was written

The sweep was remade on a later `main`, where `fn-return` refused all 64 places the fix wrote, in 13 files; 64 types
were written, not 49.

## What it leaves

The fix still writes a body with no return type, so the edit hook and `lint:fix` can leave a file `fn-return`
refuses. The person editing adds the type. Teaching the fix to write it needs the type checker and is not part of
this goal.

## Reversing it

A new answered decision that supersedes this one.
