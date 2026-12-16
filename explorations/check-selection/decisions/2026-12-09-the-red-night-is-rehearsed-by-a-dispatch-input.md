---
type: Decision
title: "The red night is proven by a rehearsal: a dispatch input fails one job, at a quiet hour"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Rehearsal input, quiet hour"
  - "Accept the tests"
  - "Wait for a real red night"
recommended: "Rehearsal input, quiet hour"
answer: "Rehearsal input, quiet hour"
decides: goals/check-selection#1
---

Question: the nightly backstop is in `main` and its first forced run was green. The goal still asks for a night made
red on purpose, showing the gate refusing and the issue naming the check. A red night stops every session's merges
until a green night. How is the red night proven?

Answer: I chose the rehearsal. The agent recommended the same.

`ci.yml`'s `workflow_dispatch` takes an input, `rehearse_red`, that fails one named job and changes nothing else. The
agent runs it once when the merge queue is empty, after telling the other sessions, reads the gate's refusal and the
issue, then asks for a green night to clear it.

Rationale: it proves the real path on GitHub, end to end, where the gate's tests prove only the rule. It costs two
full runs and about an hour without merges, at an hour chosen for that.

Reverse: remove the input and the job `rehearsal` from `ci.yml`.
