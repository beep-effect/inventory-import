---
type: Decision
title: "A sign-in feature flag for each capability that differs by stage"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Flag what differs"
  - "Each screen's read says"
  - "No flag; 404 is a refusal"
recommended: "Flag what differs"
answer: "Flag what differs"
---

## Question

Three stage classes serve three route sets, and `SignInFeatures` flags only part of the difference, so a ported screen can call a route that answers 404 elsewhere ([report 01](../research/01-our-auth-surface.md)). How does a screen know its stage serves a capability?

## Answer

Benjamin chose "Flag what differs"; the agent recommended the same. `SignInFeatures` gains a flag for each capability this goal draws whose routes differ by stage (for example connected apps and linked accounts). A capability served on every stage, such as the sessions list, has none. The flags are set where the existing ones are.

## Rationale

- One schema in the contract says what the stage offers, as it does today.
- Rejected, each screen's read: spreads the stage's shape over many answers.
- Rejected, a 404 as a refusal: a person is shown a control that cannot work.

## How to reverse

A new decision; the flags are one schema and its server reading.
