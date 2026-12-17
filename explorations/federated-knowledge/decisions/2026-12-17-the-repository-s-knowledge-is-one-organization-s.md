---
type: Decision
title: "The repository's knowledge is one organization's"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces#4
options:
  - "Your organization only"
  - "Every organization"
recommended: "Your organization only"
answer: "Your organization only"
---

# The repository's knowledge is one organization's

## Question

The model Worker's GitHub readers serve evidence and plan steps from `beep-effect/inventory-import`. Which
organization's knowledge is that repository?

## Answer

Your organization only. I chose; the agent recommended the same. The model Worker is given one organization id as
`KNOWLEDGE_GITHUB_ORGANIZATION`, and the readers answer that organization alone. Every other organization gets no
excerpt and no plan steps, so tenancy is kept in the service.

- **Rejected: Every organization.** Every tenant could open this repository's evidence through the app.

## How to reverse

Record a new decision; the readers' organization check and the binding change.
