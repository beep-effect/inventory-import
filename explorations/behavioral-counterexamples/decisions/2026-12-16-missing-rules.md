---
type: Decision
title: "Keep disputed examples for a decision"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the example and ask me to settle the missing rule. Only report a defect against an established requirement."
  - "Treat conflicting publications as a defect by default. Allow exceptions for actions explicitly defined as provisional."
  - "Search only for violations of written rules. Leave ambiguous cases out of the pilot."
recommended: "Keep the example and ask me to settle the missing rule. Only report a defect against an established requirement."
answer: "Keep the example and ask me to settle the missing rule. Only report a defect against an established requirement."
---

# Keep disputed examples for a decision

## Question

How should an agent judge conflicting publications when no rule says whether the first publication was final?

## Answer

Keep the smallest reproducible example and show Benjamin what each observer saw.
Ask him to decide the missing rule. A defect report must name an established requirement
and show how the example violates it.

## Rationale

The [failed notification](../research/01-two-workflow-histories.md) shows why the distinction
matters. Assuming every publication is final could reject a valid provisional message.
Discarding the example would hide a decision that can change what a customer does.

## How to reverse

Record a new decision if a domain gives agents a default interpretation for an otherwise
ambiguous action. Preserve the observation when its classification changes.
