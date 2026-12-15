---
type: Decision
title: "Finish migration and enforcement in one staged goal"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "One goal in stages"
  - "One atomic change"
  - "Two goals"
recommended: "One goal in stages"
answer: "One goal in stages"
---

# Finish migration and enforcement in one staged goal

## Question

When should the checks start blocking changes?

## Answer

One goal in stages. I chose what the agent recommended.

## Rationale

Ship the generator and checker together. Protect new workspaces immediately. Migrate existing docs in reviewed batches and remove the temporary baseline before closing. One change would make 85 documents hard to review. Two goals could leave the migration unfinished.

## How to reverse it

Supersede the rollout and explicitly transfer any remaining paths and acceptance criteria.
