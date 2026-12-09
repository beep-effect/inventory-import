---
type: Plan
title: "safe-fixes, plan"
description: The steps of the safe-fixes goal, their status, and what each waits on.
---

# Plan

[SPEC](SPEC.md) holds the objective, the constraints and acceptance; the
[brief](../../explorations/codemods/BRIEF.md) holds the sketch. Status is `todo`, `doing`, `done` or `dropped`.

Started by Benjamin on 2026-12-05. The rewrites, case by case, are in [the fix designs](history/2026-12-05-fix-designs.md) and the hook in
[the hook fold design](history/2026-12-05-hook-fold-design.md). Each fix names its law's row in
[the census](../../explorations/codemods/research/01-law-census.md), which gives the rewrite; the census read some
checks by their header alone, so each step first reads its law's check end to end and confirms the rewrite is safe.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The schema of an edit and of a fix's result; the applier (overlaps refused, one oxfmt pass) and its tests | nothing | done #1370 |
| 2 | The one-parse runner: a file read and parsed once, given to every law that has a `fix` | 1 | done #1370 |
| 3 | Record the time of one call of today's four hooks on a fixed file | the compute limit | done [the figures](history/2026-12-05-the-hooks-before-the-fold.md) |
| 4 | The one hook: fix, format, then the findings of `defaults`, `shapes` and `idioms` from the same tree; `.claude/settings.json` names it | 2 | done #1387 |
| 5 | The hook carries `imports`, `sort-imports` and `type-imports`; seen in a real agent edit | 4 | done #1387, [seen](history/2026-12-09-the-one-hook-after-the-fold.md) |
| 6 | The hook's record: one line a call in a git-ignored file | 4 | done #1387 |
| 7 | `lint:fix` runs every safe fix through the runner | 2 | done #1387 |
| 8 | The fix for `option-identity`, then its sweep | 1 | doing: the fix is in #1387, the sweep is not run |
| 9 | The fix for `test-bodies`, then its sweep | 1 | doing: the fix is in #1387, the sweep is not run |
| 10 | The fix for `props-types` | 1 | done #1387 |
| 11 | The fix for the `None` shapes and the guard shape of `test-asserts`, then its sweep | 9 | doing: the fix is in #1387, the sweep is not run |
| 12 | The fix for the Info of `reporting` | 1 | done #1387 |
| 13 | The fix for the spelling of `hazards` | 1 | done #1387 |
| 14 | The fix for the comment form of `module-headers` | 1 | done #1387 |
| 15 | Record the time of one call of the one hook on the same file as step 3 | 3, 5 | done [the figures](history/2026-12-09-the-one-hook-after-the-fold.md) |
| 16 | The documents: `docs/laws.md`, `docs/commands.md`, `docs/agents.md` | 5, 7 | todo |
| 17 | Close the goal: the SPEC's status, the Acceptance boxes, a closing note | all | todo |
