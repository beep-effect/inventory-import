---
type: Decision
title: "The holder starts the next planned work when the merge queue is empty"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "A named pull request sweep"
  - "Fill empty lanes unasked"
  - "No question when advice is \"stop\""
  - "Sweep timer back on"
recommended: "Fill empty lanes unasked"
answer: "Fill empty lanes unasked"
---

# The holder starts the next planned work when the merge queue is empty

**Question.** Which rules should I add to the orchestrator and closeout skills in beep-effect and inventory-import? Pick
all that apply. Each comes from something you keep typing by hand.

**Answer.** Benjamin picked all four options, and the agent had recommended all four. This file records "Fill empty
lanes unasked"; each other pick is recorded where it is built.

**What follows.** At each wake with an empty merge queue the holder reads the active goals' plans, starts the steps
that need no decision of Benjamin's and asks about the others in one round. `machine-load` and the delegation rules in
force still apply. The skill sets no limit of its own on agent runs.

**Rationale.** Benjamin was the one who noticed that nothing was running, and the plans already said what came next.

**Reverse.** Remove "Keep work started" from the orchestrate skill.
