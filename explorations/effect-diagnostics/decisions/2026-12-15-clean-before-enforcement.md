---
type: Decision
title: How should the first rule handle existing findings?
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Review and clear before enforcement
  - Allow a shrinking ledger
  - Keep the first rule advisory
recommended: Review and clear before enforcement
answer: Review and clear before enforcement
---

## Question

How should the first rule handle existing findings?

## Answer

Review and clear every existing finding before enforcing the first rule. Resolve behavior changes explicitly.

## Rationale

Starting a previously lost write can change product behavior. A ledger leaves known omissions in place. An advisory report alone offers no lasting protection.

## Revisit

Revisit if a case cannot be classified without changing the intended workflow.
