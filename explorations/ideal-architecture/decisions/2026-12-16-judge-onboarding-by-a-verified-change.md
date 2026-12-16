---
type: Decision
title: "Judge onboarding by a new agent's first verified change"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Give reviewers that explicit standard. Judge onboarding by how soon a new agent can make and verify a correct change."
  - "State that agents write the code here and explain time to certainty. Leave the evaluation criteria entirely to each reviewer."
  - "Tell reviewers to exclude human onboarding difficulty from repository ratings altogether, even when setup problems also affect verification."
recommended: "Give reviewers that explicit standard. Judge onboarding by how soon a new agent can make and verify a correct change."
answer: "Give reviewers that explicit standard. Judge onboarding by how soon a new agent can make and verify a correct change."
---

# Judge onboarding by a new agent's first verified change

## Question

How should reviewers weigh strictness and the effort of learning this repository?

## Answer

Benjamin chose the first option on the agent's recommendation. Give credit for a boundary or check that
prevents a mistake, identifies it early or supplies a reliable fix. Judge onboarding by how soon a new agent
can make and verify a correct change. Report checks that waste time, mislead the agent or miss the error
they claim to catch.

## Rationale

Agents write the code here. A person can trust a convention that the repository enforces without memorizing
it or rereading every patch. The [fresh-clone trials](../../../goals/reference-grade/history/2026-12-15-inside-trials.md)
show both sides. A rule pointed to the exact comments to repair. The generator had written those comments
incorrectly in the first place. Both findings belong in a review.

- Leaving the criteria implicit lets reviewers mistake the effort of memorizing conventions for the cost of a change.
- Ignoring setup entirely would hide real obstacles to running the app and verifying a change.

## Reversing it

Record a new decision naming the reviewer's audience and what evidence should count for onboarding.
