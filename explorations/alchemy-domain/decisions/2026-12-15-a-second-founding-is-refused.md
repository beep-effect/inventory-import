---
type: Decision
title: "A second founding of an organization is refused"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Refuse: AlreadyFounded"
  - "Answer as founded again"
recommended: "Refuse: AlreadyFounded"
answer: "Refuse: AlreadyFounded"
---

Asked in #1929 (move 6, the people model in memory).

**Question:** The operator sends `FoundOrganization` for an organization id that is already founded, or whose first admin is
already a member. What does the second founding answer?

**Answer:** I chose the refusal `AlreadyFounded`; the agent recommended the same. Nothing is recorded. A second press of
the same command still gets the first press's stored answer.

**Why:**
- The operator reads that the id is taken.
- Rejected, answer as founded again: a mistyped second organization with a taken id would look founded while
  nothing was created.
