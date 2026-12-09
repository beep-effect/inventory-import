---
type: Decision
title: "Trial 1's two breaks are tried on the existing tests first"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Check the existing tests first"
  - "Widen the model"
  - "Make the replay a goal now"
  - "Drop the experiment"
recommended: "Check the existing tests first"
answer: "Check the existing tests first"
---

# Trial 1's two breaks are tried on the existing tests first

I chose; the agent recommended the same.

## Question

[Trial 1](../research/02-trial-1-a-quint-model-replayed-on-the-writer.md) passed the code as it is and caught a
planted deletion of the wait on `ItemRows` in the writer and in the walk. It found no fault in the code and
recommends no goal yet. What happens with it next?

## Answer

The same two deletions are planted again and the existing saga tests and Verify's search are run against them. If
they already fail, the replay adds a second witness and little else, and the experiment can end with its one line.
If they miss the deletions, the replay has found a gap, and a narrow goal for it is asked about then.

## Rationale

The trial ran only its own tests, so its report cannot say whether it guards anything the repository does not
already guard. The check costs under an hour and decides between the three other options.

Widening the model to a reopen, a second confirm and restored replacements is another half day of a lane, spent
before knowing whether the first model earned its keep. A goal now would put the replay in CI while the model is
checked only by hand, since CI has no JVM. Dropping it now leaves the question unanswered.

## How to reverse

A new decision after the check: widen the model, seed a goal for the replay, or end the experiment.
