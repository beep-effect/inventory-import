---
type: Decision
title: "The verify skill follows pstack's contract, in the agent kit"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "pstack's contract, written into .agents/skills"
  - "Claude Code's /run-skill-generator"
  - "By hand from the journeys"
recommended: "pstack's contract, written into .agents/skills"
answer: "pstack's contract, written into .agents/skills"
---

# The verify skill follows pstack's contract, in the agent kit

I chose; the agent recommended the same.

## Question

Trial 3 is a generated verify skill: a scripted way to start the app, drive one feature of the import as a person
does and keep the evidence. What produces it, and where is it written?

## Answer

An agent follows the contract of pstack's `create-verification-skill` (the sections Launch, Doctor, Drive,
Evidence, Cleanup and Helpers, a map of the top features, and one end-to-end run before hand-over) and writes the
skill into `.agents/skills`. Its driver is a journey command, as the commands-only rule requires.

## Rationale

The contract was read by a sceptic, and two of the three research lanes chose it. pstack's skill itself writes
under `.cursor/skills/`, and Claude Code's `/run-skill-generator` under `.claude/skills/`: either serves one
harness. `.agents/skills` is where every harness used here reads its skills.

Writing the skill by hand from the journeys would test the journeys, not whether a generated skill is worth having,
which is the trial's question.

## How to reverse

Delete the skill's folder. The journeys it drives are not changed by the trial.
