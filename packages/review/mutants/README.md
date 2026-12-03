# Mutants of the review's rules

What the review's tests are worth, measured by breaking its rules on purpose. The runner, the classes (`rule`,
`proof`, `story`, `neither`, `timeout`, `error`), how a run compares with what each mutant keeps, and how to add one
are the catalog model's: `packages/catalog/domain/mutants/README.md`. This page says only what is here.

No proof reads this package, so no mutant names a `proof`: the runner runs each against the story files alone, and
only a story can hold it. Every mutant is kept as `story`, with the failing tests of its first run in `trialStories`.

`mutants.json` holds 40 mutants, each run against the 11 test files it names in `stories`: the review's own story
(`test/Draft/Review.test.ts`), undo's history, the two properties of decisions and of a row's cells, long values, the
file of held rows, the grid's widths and layout, empty values, reserved keys and the region's atoms
(`test/Region/ReviewRegion.atoms.test.ts`, the one that drives the grid's widths through the screen's own atoms). The
package's other eleven test files were left out: four of them (`DraftFormat`, `ImpossibleStates`, `SavedProgress`,
`StoredKeys`) were in the first two runs and failed for no mutant, and the other seven read none of the rules mutated
here.

| Target | File | What is changed |
| --- | --- | --- |
| `Act` (11) | `src/Draft/Act.rules.ts` | the 200 steps undo keeps, the redo a new decision empties, an accept lifting an undone fix, the rows a group accept and a group choice leave unticked, the count a keep says it left out, a leave-out and an edit made to record nothing, an edit of a row already there, a reject of a typed value, a one-row accept handed on as a group act, and where focus returns after an undo |
| `Standing` (6) | `src/Draft/Standing.rules.ts` | a row already there, a twin the person decided on purpose, a problem nothing on the screen can settle, "Kept" read while nothing is left out, a typed value checked again by the caller's rule, and a kept row left out that forgets it was kept |
| `Lines` (4) | `src/Draft/Lines.rules.ts` | a group the person split, "Next problem" wrapping round, a finished kind left on the work list, and the phone's progress floored at zero |
| `Groups` (3) | `src/Draft/Groups.rules.ts` | a row that cannot be imported as written kept out of a group, groups largest first, and a problem kind narrowing Needs you |
| `Confirm` (4) | `src/Draft/Confirm.rules.ts` | the button naming an unmatched column, the idle button while decisions are open, and in the result who decided a held row and which row was kept |
| `DraftWords` (5) | `src/Draft/DraftWords.rules.ts` | the caller's own reason first, a blank left-out sentence, a fix with no confidence asked as a question, an alternative longer than a cell, and the column a cross-column choice writes |
| `GridWidths` (4) | `src/Grid/GridWidths.rules.ts` | the actions column in a review open only to look, for a row left out for a kept row, and at its least width; the Status column at its most |
| `values` (3) | `src/Draft/values/Counts.value.ts`, `src/Draft/values/ReviewDecision.value.ts`, `src/Region/values/Fix.value.ts` | the outcomes adding up to the rows in the file, a typed value protecting a twin from a keep, and only a model's low guess held back for typing |

By kind: 28 `check` (a check removed or a boundary moved), 10 `field` (a value made wrong), 2 `nothing` (a leave-out
and an edit that record nothing).

How the expectations were recorded, on 2026-12-03, two at a time at a load average of 45 to 90. The first run of all
40, against 14 story files, exited 1 in 43 s of wall time: 36 were held by a story and 4 by neither. Each of the four
was held by a new test, each a case the person meets:

- `standing-leaveout-remembers` (a kept row left out, then put back, comes back open): "a kept row left out and put
  back is kept again, and its twin is left out for it again", in `test/Draft/Review.test.ts`.
- `confirm-kept` (no ready row of the result says it was kept over its twin): "the import result marks the row kept
  over its twin, and no other", in `test/Draft/Review.test.ts`.
- `grid-actions-readonly` (a review open only to look gives its actions column room for answers it does not show):
  "a review open only to look gives its actions column the quiet width: it has no answers to press", in the new
  `test/Grid/GridWidths.test.ts`.
- `grid-status-most` (a long problem label widens the Status column without end): "a long problem label never makes
  the Status column wider than 200 px", in the same file.

The second run, with the new file among the stories, exited 0 in 48 s: all 40 held by a story. Its failing tests became
each mutant's `trialStories`. The four story files that held nothing were then taken out, and a third run of all 40
exited 0 in 88 s at a load near 85, every mutant `same` and its failing tests exactly those recorded. A fourth, after
the put-back test came to read its twin through `Effect.fromOption` (the test-asserts law), exited 0 in 84 s, all 40
`same`. No mutant was dropped. One change was considered and not written: taking the stored-row check out of a reject
(`RowView.guards.stored` in `revert`) changes nothing, since a row already there carries no marks and the check before
it already returns.

Twenty-three mutants are held by one test only. Three are held by a property as well as by examples
(`act-edit-nothing`, `standing-recheck`, `values-counts-total`), and none by a property alone, so a property that is
not seeded and finds another case from one run to the next cannot change a mutant's class.

The sample is seven: a leave-out that records nothing, a keep's count, a twin decided on purpose, a row that cannot
be imported in a group, the idle button, a fix with no confidence, and outcomes that do not add up. It took 19 s, and 11 s on a
second run.

```sh
bun run beep mutants packages/review --sample     # the seven of the sample, under half a minute
bun run beep mutants packages/review --all --jobs 2
```

From this folder the same is `beep-cli mutants . --sample` (the `mutants:sample` script, which `bun run beep check proofs` runs)
and `beep-cli mutants . --all` (`mutants`). Run them with the Node the repository pins (22, `.tool-versions`), for
example through mise's shims (`PATH="$HOME/.local/share/mise/shims:$PATH"`). The model-inputs law
(`bun run beep laws model-inputs`) walks only packages whose `beep.layer` is `domain`, so it does not hold this
package's inputs yet; `turbo.json` names the whole `src` and `test` for that reason.
