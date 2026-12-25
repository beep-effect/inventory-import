---
type: History
title: Every law before and after
description: The findings of every law compared between the CLI from before the goal and the one after it, on one old tree with defects planted
---

The goal rewrote or split about a dozen laws. This is the comparison its acceptance asks for, made on GitHub's runners
from a throwaway branch (run [51719459708](https://github.com/beep-effect/inventory-import/actions/runs/51719459708)).

## What was compared

- **One tree:** main at `03a3123b69`, from before the goal, once as it was and once with three planted files (a module, a
  database adapter and a test) that break many laws.
- **Two CLIs:** that commit's own, and pull request #2376's at `71d4630ecd`. Each read the same tree.
- **Read as equal:** times and the checkout's path were taken out, and the lines were sorted, before comparing.

## What came out

| Tree | Laws | Same | Different |
| --- | --- | --- | --- |
| Planted | 86, run by name | 84 | `configs` and `law-inputs`, below |
| Planted | documentation laws | 62 lines on each side | none |
| Clean | documentation laws | 8 lines on each side | none |

- **`configs`** is now two laws, one for the source projects and one for the test projects. The two halves together print
  every finding the old one printed, and only the counts in their headings differ. Each half refuses the planted defects.
- **`law-inputs`** refuses the old tree because the new CLI names a law task, `configs-tests:check`, that the old tree
  does not have.
- 28 of the other laws refused the planted tree, with the same lines from both. Among them are these rewritten by the
  goal: `promises`, `auth-table-writes`, `process-exits`, `identity`, `provenance`, `comment-paths`, `try`,
  `misused-spread` and `deprecated-apis`.

## What it does not show

- **The old CLI on the clean tree gave no output.** Its runner was lost. The planted tree is the clean one with three
  files more, so a finding elsewhere would have shown in both columns there. One did: both CLIs refuse
  `scratchpad/tsconfig.json` on this tree.
- **`shapes`, `service-shape`, `typed-lint` and `discarded-nested-effect` found nothing on either side**, since no planted
  file broke them. Their own tests refuse a defect: `Shapes.test.ts`, `ShapeRules.test.ts`, `TypedLint.test.ts` and
  `DiscardedNestedEffect.test.ts`.
