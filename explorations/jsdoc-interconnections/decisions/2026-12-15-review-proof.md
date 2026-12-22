---
type: Decision
title: "What proof closes a package review?"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Review every block, independently verify edits and omissions"
  - "Review every block, independently verify edits only"
  - "Run the full ten-role quality panel per package"
recommended: "Review every block, independently verify edits and omissions"
answer: "Review every block, independently verify edits and omissions"
superseded_by:
  - "explorations/jsdoc-interconnections/decisions/2026-12-22-fix-the-missing-links-and-read-only-the-edits#reading blocks the sweep does not change"
---

# What proof closes a package review?

## Answer

Benjamin chose the recommendation. Record a disposition for every block, including unchanged ones.
A second reader checks edits and omissions independently. Escalate after three unresolved rounds.

## Rationale

Verifying only edits misses relationships the first reader overlooked. Repeating the full ten-role
panel per package spends time on unrelated concerns. Keep the quality loop's separation of duties,
concrete findings, bounded retries and evidence of closure.

## Reversal

Supersede this decision and change the completeness test for review receipts.
