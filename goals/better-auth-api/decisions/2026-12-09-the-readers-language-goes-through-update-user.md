---
type: Decision
title: "The reader's language is written through api.updateUser with the person's headers, as an additional user field"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "api.updateUser with the person's headers, language as an additional field"
  - "Stays our own write"
recommended: "api.updateUser with the person's headers, language as an additional field"
answer: "api.updateUser with the person's headers, language as an additional field"
decides: goals/better-auth-api#8
---

# The reader's language goes through updateUser

**Question.** `ReaderPreferences.adapter.ts` writes `user.language`, a column on Better Auth's `user` table. How is
it written (open question 6 of the [SPEC](../SPEC.md))?

**Answer.** I chose "api.updateUser with the person's headers, language as an additional field"; the agent
recommended the same. In the SPEC the label reads "additional field"; the dialog said "extra field".

**Rationale.** Declared as an additional field, the column moves with Better Auth's `user` table to whichever store a
stage chose, and the write goes where Better Auth writes. `/update-user` stays disabled over HTTP, so a person still
cannot rename themselves; the server call is the only way in. Rejected: our own write, which would be the one
hand-written write left on `user`.

**Reverse.** A new decision making the preference our own table.
