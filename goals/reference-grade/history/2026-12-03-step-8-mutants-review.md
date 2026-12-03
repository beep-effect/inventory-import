---
type: History
title: Mutants of the review's rules
description: Step 8's lane for @inventory/review. Forty mutants of the review's rules, held by its stories alone; four survivors of the first run held by three new tests; mutants and mutants:sample wired in the package.
from: goals/reference-grade
---

# Mutants of the review's rules

Step 8 asks for `mutants:sample` in `bun run proofs` for `@inventory/review`, each survivor killed or named. The
review has no proof, so this lane rests on the runner taking a mutant with no `proof` and a package two folders deep
(PR #770, not merged when this was written; this branch sits on it).

## What was done

- `packages/review/mutants/mutants.json`: 40 mutants, every one kept as `story`, run against 11 story files.
  By target: `Act` 11, `Standing` 6, `Lines` 4, `Groups` 3, `Confirm` 4, `DraftWords` 5, `GridWidths` 4, `values` 3
  (`Counts`, `ReviewDecision`, `Fix`). By kind: 28 `check`, 10 `field`, 2 `nothing`.
- A sample of seven, one or more of each kind, across six of the eight targets.
- `packages/review/package.json`: the `mutants` and `mutants:sample` scripts. `packages/review/turbo.json` (new,
  `extends: ["//"]`): both tasks, on `//#patches:installed`, the package's own `transit` (the source of what it imports)
  and `@beep/repo-cli#transit`, with the package's `src`, `test`, `mutants`, its configs, `tsconfig.base.json` and
  `vitest.shared.ts` as inputs.
- `packages/review/mutants/README.md`: what is mutated, the counts, how the expectations were recorded, and the
  commands.

## Runs

All with `--jobs 2`, Node 22 through mise's shims, at a load average of 45 to 100.

1. All 40 against 14 story files: exit 1, 43 s of wall time. 36 held by a story, 4 by neither.
2. With the new tests and `test/Grid/GridWidths.test.ts` among the stories: exit 0, 48 s. All 40 held by a story; the
   failing tests of each became its `trialStories`.
3. Four story files that held nothing (`DraftFormat`, `ImpossibleStates`, `SavedProgress`, `StoredKeys`) taken out:
   exit 0, 88 s (load near 85), every mutant `same`, its failing tests exactly those recorded.
4. The put-back test rewritten to read its twin with `Effect.fromOption` (the test-asserts law refused a hand
   narrowing): exit 0, 84 s, every mutant `same`.

`--sample`: exit 0, 19 s, and 11 s after run 4. `turbo run mutants:sample --filter=@inventory/review`: 2 tasks
successful, 14 s.

## Survivors

Each was held by a new test; none was dropped.

| Mutant | What it did | Held by |
| --- | --- | --- |
| `standing-leaveout-remembers` | a kept row left out forgot its keep, so put back it came back open | "a kept row left out and put back is kept again, and its twin is left out for it again" (`test/Draft/Review.test.ts`) |
| `confirm-kept` | no ready row of the import result said it was kept over its twin | "the import result marks the row kept over its twin, and no other" (`test/Draft/Review.test.ts`) |
| `grid-actions-readonly` | a review open only to look gave its actions column room for answers it does not show | "a review open only to look gives its actions column the quiet width: it has no answers to press" (`test/Grid/GridWidths.test.ts`, new) |
| `grid-status-most` | a long problem label widened the Status column past 200 px | "a long problem label never makes the Status column wider than 200 px" (`test/Grid/GridWidths.test.ts`) |

One change was considered and not written: the stored-row check of a reject (`RowView.guards.stored` in `revert`) is
equivalent, since a row already there has no marks and the check before it already returns.

## Not covered

`bun run beep laws model-inputs` passes, but it walks only packages whose `beep.layer` is `domain`; the review's is
`review`, so the law does not hold these inputs. The inputs name the whole `src` and `test`, which covers what the
stories import. Whether the law should take the review in is for the step's owner.
