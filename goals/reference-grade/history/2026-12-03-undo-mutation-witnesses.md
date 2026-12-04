---
type: History
title: "Undo mutation witnesses reach the rule they break"
description: "Record the candidate fix for the undo mutants that weakened in the nightly proof run."
---

# Undo mutation witnesses reach the rule they break

The [December 3 nightly run](https://github.com/beep-effect/inventory-import/actions/runs/47085834561) classified
five undo mutants as weaker. Their witnesses reached the decision with a nonpositive history change. The command
tried to put that change in `ActCounted.holds`, which accepts only a positive change or none, and threw before the
prover could observe the mutated result. The command now puts only positive changes in `holds` and refuses an undo
when the level beneath it has a negative change. The rule covers the whole negative range the model admits, including
the history-cut marker. The unmutated undo proof passed all 70 rules over 342 paths.

Targeted runs classified `undo-history`, `undo-seal`, `undo-stepundone-next`, `undo-stepundone-below`, and
`undo-actcounted-flags` as breaking their expected rules. The neighboring `undo-actcounted-holds` mutant still
breaks its expected rule. The full hosted nightly remains a separate check.

The model lock was generated on `beep-worker` by running the catalog verifier with `UPDATE_VERIFY_LOCK=1`. The
generation run proved the changed rule and reported its difference from the prior lock. The generated lock diff
changes only `UndoRowStep.AnUndoStopsWhereTheHistoryWasLetGo`. Hosted CI on
`545dc524fd96cb310d01549c0a38094139872177` passed
[the proof against the review region](https://github.com/beep-effect/inventory-import/actions/runs/47290308980/job/144897126661)
with zero cached tasks and passed its
[mutation sample](https://github.com/beep-effect/inventory-import/actions/runs/47290308980/job/144897126656).
The seven-night acceptance sequence still needs scheduled runs.
