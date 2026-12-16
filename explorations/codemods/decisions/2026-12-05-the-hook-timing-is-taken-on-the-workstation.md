---
type: Decision
title: "The hook's timing is taken on the workstation, as one measurement under the compute limit"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, that one measurement"
  - "Measure it in CI instead"
  - "Hold until the limit lifts"
recommended: "Yes, that one measurement"
answer: "Yes, that one measurement"
decides: goals/safe-fixes#3
---

# The hook's timing is taken on the workstation

## Question

Step 3 of `safe-fixes` needs the time of the four edit hooks on one file before they are folded: ten runs of four
short `bun` processes, about 20 s of processor time, one at a time. The workstation's compute limit forbids local
measurement. May it be taken there?

## Answer

Benjamin chose "Yes, that one measurement"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Yes, that one measurement.** Ten runs of the four hooks now, and the same ten of the folded hook when it exists
  (step 15). Nothing else local: no test, type-check or law.
- **Measure it in CI instead.** No load on the workstation; the figure is a hosted runner's, not the machine agents
  edit on, and it costs a change to a workflow.
- **Hold until the limit lifts.** Steps 3 and 15 stay owed, and the goal cannot be called complete until they are
  taken.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one; step 15 then waits or moves to CI.
