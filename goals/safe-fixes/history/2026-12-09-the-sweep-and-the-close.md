---
type: History
title: "Steps 8, 9, 11 and 17: the sweep and the close"
description: What `bun run beep lint sweep` did on 2026-12-09, the two things its first try found, and what was not checked.
date: 2026-12-09
---

# The sweep and the close

Steps 8, 9, 11 and 17.

## The sweep

`bun run beep lint sweep` ran on `main` at a843a2eb3 and landed as #1455, with these lines:

```
lint:fix: safe fixes: option-identity:check: 18 places in 13 files
lint:fix: safe fixes: test-asserts:check: 49 places in 44 files
lint:fix: safe fixes: test-bodies:check: 64 places in 13 files
70 files lowered in 4 ledgers
```

`main` moved before it could merge, so `main` at e598ed832 was merged into the branch, `main`'s side taken whole in
five conflicted files, and the command run again: 1 more `option-identity` place, 22 files lowered. #1455 merged as
b7a0f75e4.

The `option-identity` and `test-bodies` ledgers are empty. `test-asserts` keeps the places its fix does not write.

## Two things the first try found

- **The `test-bodies` fix states no return type.** It writes `Effect.fnUntraced(function* () {…})`, and `fn-return`
  refuses a generator with none. The first sweep (#1432) failed the root laws on it and was closed. Benjamin chose
  that the types are written by hand on the sweep's branch
  ([the decision](../../../explorations/codemods/decisions/2026-12-09-the-sweep-carries-hand-written-return-types.md)):
  64 of them, a second commit of #1455. The fix itself is unchanged, so an edit it rewrites still needs its type from
  the person editing.
- **`lint:fix --full` read the skills' scripts.** After the four untyped rules became errors, the root lint failed on
  54 places under `.agents/skills/`. Benjamin chose that the root lint ignores `.agents`
  ([the decision](../../../explorations/ideal-architecture/decisions/2026-12-09-the-root-lint-ignores-the-skills-folder.md));
  #1438 landed it before the sweep was remade.

## Not checked

The sweep's checks ran on tbk-worker and in hosted CI, never on the workstation. The cost of the folded hook is in
[the one hook after the fold](2026-12-09-the-one-hook-after-the-fold.md): about 0.9 s more wait for an edit than the
four hooks it replaced.
