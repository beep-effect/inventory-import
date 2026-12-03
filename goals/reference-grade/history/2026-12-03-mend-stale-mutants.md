---
type: History
title: Three catalog mutants mended after every mutant applies
description: gundo-own, row-actcounted-holds and undo-actcounted-holds no longer applied once #767 made a sample apply every mutant
from: goals/reference-grade
---

# Three catalog mutants mended

#767 made every run apply every mutant of a package, so a sample run fails on one whose old text moved. Three catalog
mutants had not applied since #697 (42fa578a), which wrapped the undo-group guard over several lines and made the
import's `holds` an Option. #767's own run took no catalog sample, since it changed no catalog file, so main's first
run after it is where they showed (public-surface saw them first, on d662a41e).

- `gundo-own`: the old text is the guard as it is now laid out; the change still removes it.
- `undo-actcounted-holds`: `holds: under.change === 0 ? O.none() : O.some(under.change),` becomes the same over
  `row.state.change`, the decision taken back.
- `row-actcounted-holds`: `holds: O.some(change),` becomes `O.some(change + 1)`. The first try,
  `O.some(life.state.changes)`, gave 0 on an import with no act yet, which the event's own schema refuses before any
  rule reads it: the proof then said "not proved" and the run called it weaker.

Run on this branch with `--only` on the three: each held by `TheImportsEventSaysWhichDecisionTheRowHolds` or the group
rules, as recorded (`same`). The sample (`--sample --no-baseline`) passed, every mutant applying.
