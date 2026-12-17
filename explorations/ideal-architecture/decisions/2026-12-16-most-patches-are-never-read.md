---
type: Decision
title: "The README says most patches are never read"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Most patches I never read"
  - "I don't read the patches"
  - "Keep today's softer line"
recommended: "Most patches I never read"
answer: "Most patches I never read"
---

# The README says most patches are never read

## Question

The README's opening now says who does what here: people operate, agents write the code. How plainly should it
say that Benjamin does not read the code?

## Answer

Benjamin chose the first option on the agent's recommendation. The opening reads "I read decisions and
evidence. Most patches I never read."

## Rationale

The sentence tells a reviewer what Benjamin's trust in a change rests on, which
[REVIEWING.md](../../../REVIEWING.md) then lists: decisions, goals, the pull request's own account and the
screen.

- "I don't read the patches" is the stronger claim, and a reviewer would hold him to it word for word.
- The line the README already had, "even when I never read the patch", sits in the
  [time to certainty](../../../README.md#time-to-certainty) section. A reader who stops at the opening never
  reaches it.

## Reversing it

Record a new decision with the sentence that replaces it and what changed in how the work is reviewed.
