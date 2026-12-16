---
type: Decision
title: "A method whose signature the platform sets is written as a rest tuple"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Accept the rest tuple"
  - "Add a law exception"
recommended: "Accept the rest tuple"
answer: "Accept the rest tuple"
---

# A method whose signature the platform sets is written as a rest tuple

## Question

The dual law reads a method of two values as one that must be dual. `WorkflowEntrypoint.run(event, step)` and the
rehearsal fixture's `rehearse` take two because the platform sets their signature. Write them as
`run(...[event, step]: [E, S])`, or teach the dual law to skip a method that overrides a platform class?

## Answer

The rest tuple. The signature stays the platform's, the law passes, and the tooling does not change.
