---
type: Decision
title: "The People list is a query, and a member's events hold ids only"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "A query"
  - "A live view"
recommended: "A query"
answer: "A query"
---

Asked before move 6 (people) began, since it fixes the shape of every `Member` event.

**Question:** Is the People list a query read again at your own change, or a live view?

**Answer:** I chose a query; the agent recommended the same. The list reads the member rows joined with the account
(`access-13`, `web-40`). `access-12`, the live view, is closed by this answer.

**Why:**
- Events hold ids only, so a person renaming their account shows everywhere at once.
- A removed person's reads end through each read's `validate` and the session's expiry, with no view to end.
- Rejected, a live view: another admin's change would appear with no reload, but events would carry name and email,
  and an account rename would not be seen until that person's next event.
