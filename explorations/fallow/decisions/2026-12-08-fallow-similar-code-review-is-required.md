---
type: Decision
title: "The similar-code review is a required check on main"
date: 2026-12-08
state: superseded
chose: benjamin
asked: dialog
options:
  - "Make it required"
  - "Advisory only"
  - "Required later"
recommended: "Make it required"
answer: "Make it required"
decides: "goals/fallow-burndown#10"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-26-similar-code-is-reported-at-night-and-blocks-nothing"
---

# The similar-code review is a required check on main

Question: the job `Fallow similar code review` in `fallow.yml` fails on a candidate with no verdict, but main required
only "Check, test and build" and "Proofs and search of the model", so a pull request could merge with it red. The clone
law already runs inside "Check, test and build".

Answer: make it a required check on main once step 5's pull request lands. Benjamin chose this; the agent recommended
the same. A job no one has to pass does not gate, and the 2026-12-05 answer was that clones and similar code both gate.

Rejected: leaving it advisory, which lets a new look-alike function land without a verdict; and requiring it later,
after measuring its warm-cache runtime, which leaves the gate open meanwhile.

Reverse: take it off main's required checks by a new decision.
