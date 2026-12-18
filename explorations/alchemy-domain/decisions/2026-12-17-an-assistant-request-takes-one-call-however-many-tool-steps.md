---
type: Decision
title: "An assistant request with tool steps takes one of the day's calls"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#9
options:
  - "One per request"
  - "One per model step"
recommended: "One per request"
answer: "One per request"
---

Asked for ops-06, the table assistant reading items through tools made from the member's Api.

**Question:** With tools, one assistant request can take several model steps. How many of the organization's 40 calls a
day does one request take?

**Answer:** I chose one per request; the agent recommended the same. A request counts once however many tool steps it
takes, as today, and its steps are bounded. Nobody sees the 40 run out faster.
