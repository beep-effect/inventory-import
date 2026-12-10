---
type: Decision
title: "A draft that changes a claim and leaves valid-from unchanged is refused"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse and say why"
  - "Default to now"
  - "Take it from a probe, else refuse"
recommended: "Refuse and say why"
answer: "Refuse and say why"
---

# A draft that changes a claim and leaves valid-from unchanged is refused

I chose; the agent recommended the same.

## Question

Someone changes a claim's state or reason in a draft file and leaves valid-from as it was. In the T-17 case the
correction was made on 3 December and was true from 2 December. What does propose do?

## Answer

It refuses the draft and names the field: valid-from must be a new date and time, or the word `now`, which is
filled in when the draft is submitted.

## Rationale

Nothing is guessed, so a backdated correction can never be recorded as starting today by accident
([research 20](../research/20-files-lane-gemini-two-way-projection-formal-model.md)). The cost is one more thing
to type on a same-day update.

## Rejected options

- **Default to now**: a forgotten backdate is recorded with the wrong start and looks correct.
- **Take it from a probe, else refuse**: behaves differently for claims with no probe, which is harder to explain.

## How to reverse

A new decision that adds a default, if the refusal proves to be most of what people meet in the spike.
