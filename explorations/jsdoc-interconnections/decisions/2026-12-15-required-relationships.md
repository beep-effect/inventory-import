---
type: Decision
title: Require links for provable relationships and review every export
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Require provable relationships
  - Require a link or an exception
  - Keep coverage advisory
recommended: Require provable relationships
answer: Require provable relationships
superseded_by:
  - "explorations/jsdoc-interconnections/decisions/2026-12-22-fix-the-missing-links-and-read-only-the-edits#reviewing every export for additional links"
---

# When does a missing link fail CI?

## Answer

Benjamin chose the recommendation. Require both directions between a schema and its exported
`Encoded` member. Admit other unambiguous relationships when the checker can prove them. Review
every export for useful additional links. A standalone symbol can have none.

## Rationale

A quota rewards unrelated links and makes exceptions routine. Advisory coverage alone lets a known
companion disappear from the documentation without a failure.

## Reversal

Supersede this decision and change the missing-link fixtures and the coverage gate together.
