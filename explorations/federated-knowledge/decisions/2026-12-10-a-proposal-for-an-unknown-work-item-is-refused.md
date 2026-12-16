---
type: Decision
title: "A proposal for a work item the goal does not list is refused"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse unless the goal lists it"
  - "Accept, flag for the reviewer"
  - "Accept as today"
recommended: "Refuse unless the goal lists it"
answer: "Refuse unless the goal lists it"
---

# A proposal for a work item the goal does not list is refused

I chose; the agent recommended the same.

## Question

[Research 21](../research/21-files-lane-kimi-adversary-and-fit.md) found that a proposal naming a work item that
does not exist, such as an invented T-99, would create a new record for it. What does `SubmitProposal` do with an
unknown work item?

## Answer

It refuses, with a reason that names the reference: T-99 is not a step of this goal. The command needs the goal's
list of steps to check against.

## Rationale

An agent's invented reference, or a typo such as T-71 for T-17, never becomes a record and never reaches the
review queue.

## Rejected options

- **Accept, flag for the reviewer**: each invented item costs a person a ruling.
- **Accept as today**: a typo quietly makes a second item.

## How to reverse

A new decision that lets a proposal create a work item, with who may do it.
