---
type: Decision
title: "A founded organization's slug is derived from its id"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Derived from its id"
  - "Operator chooses it"
recommended: "Derived from its id"
answer: "Derived from its id"
---

Asked in #1929 (move 6, the people model in memory).

**Question:** Better Auth's organization row needs a unique slug, and `RemoveOrganization` is confirmed by typing it. Where
does a founded organization's slug come from?

**Answer:** I chose that it is derived from the organization's id; the agent recommended the same. The organization's
name is still what a person reads.

**Why:**
- It can never clash, and founding needs no further record.
- Rejected, the operator chooses it: a readable slug, at the cost of a slug claim and a refusal for a taken one.
