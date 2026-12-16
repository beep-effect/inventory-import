---
type: Decision
title: "Step 5's timed local runs wait until compute is free; its code ships on hosted CI"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Hold timings, ship code"
  - "Allow the two timed runs"
  - "Drop the local timings"
recommended: "Hold timings, ship code"
answer: "Hold timings, ship code"
decides: goals/check-selection#5
---

Question: step 5 asks for two timed local runs of `check:changed`, one on a one-file code change and one on a
documents change. I stopped local checks on every machine on 2026-12-09 because compute is short. What happens to
those timings?

Answer: I chose to hold the timings and ship the code. The agent recommended the same.

Rationale: the step's code goes to a pull request with hosted CI as its check. The step stays `doing`, with its
timings marked not measured, and the agent asks again for the two timed runs when compute is free. No local compute
is spent now, and the goal does not close on a timing nobody took.

Reverse: record a new decision that allows the two runs, or that removes the timing from the step.
