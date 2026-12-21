---
type: Decision
title: "An unanswered item Save is kept, and sent again, while the page is open"
date: 2026-12-20
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "While the page is open"
  - "Across reloads too"
recommended: "While the page is open"
answer: "While the page is open"
---

Asked for web-31, after [the Items page sends EditItem itself](../explorations/alchemy-domain/decisions/2026-12-18-the-items-page-sends-edititem-itself.md),
which makes the command id once at the Save press and sends it again after a lost answer.

**Question:** how long is an unanswered Save kept for that resend?

**Answer:** I chose while the page is open; the agent recommended the same. The press and its id are kept for the
member and the page, and sent again after a dropped connection. A reload while an answer is out shows what is stored:
the edit is there once or not at all, never twice.

**Why:** it gives the safe retry with nothing new to expire or keep apart between organizations. Rejected: keeping
unanswered presses across reloads like the review queue, which adds expiry, organization isolation and its own tests
for the moment a request is in flight.
