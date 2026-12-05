---
type: Decision
title: "A save on the long sample takes about a second, through the query"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Leave it at about 1 s"
  - "Patch the saved row in place"
  - "Read the store directly"
recommended: "Leave it at about 1 s"
answer: "Leave it at about 1 s"
---

# A save on the long sample takes about a second, through the query

**Question.** On the long sample (15,035 items) a saved cell edit shows after about a second: about 0.73 s
re-reading every item through the hosted query, 0.28 s rebuilding rows and 0.29 s in React's development build. How
should a saved edit reach the table on a long list?

**Answer.** I chose to leave it at about a second. The agent recommended the same.

**Rationale.** The hosted query stays the one read path, as
[the one-store decision](../explorations/data-table/decisions/2026-12-04-one-store-written-only-by-the-write-service.md)
says. Part of the second is the development build, and the real Items save goes through the server.

**Rejected.** Patching the saved row in place, a larger change that keeps the query; reading the store directly,
which would supersede part of the one-store decision.

**Reversal.** A new decision choosing one of the other two; the time is recorded in the experiment's notes.
