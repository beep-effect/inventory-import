---
type: Decision
title: "An organization has one directory"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "One directory per organization"
  - "Two, each pre-bound"
  - "Scoped only"
  - "One directory for the company"
recommended: "One directory per organization"
answer: "One directory per organization"
decides: goals/better-auth-plugins#14
---

# An organization has one directory

**Question.** May one organization have two directory connections?

**Answer.** I chose One directory per organization. The agent recommended the same.

**Rationale.** A second connection for the same organization is refused: it cannot provision or read a person the first one manages. A directory for another organization stays isolated, so Prairie's directory never sees Northline's people. This matches the goal's acceptance line.

**Reversal.** A later decision can allow a second directory, either once each person is bound to it or scoped to its own records.
