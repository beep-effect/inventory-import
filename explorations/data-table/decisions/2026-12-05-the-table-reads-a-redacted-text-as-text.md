---
type: Decision
title: "The table reads a redacted text as text"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#4
options:
  - "Teach the table redacted text"
  - "Keep it drawn by the screen"
  - "SF-2 exception for PeopleRow"
recommended: "Teach the table redacted text"
answer: "Teach the table redacted text"
---

Question: People's row holds the email redacted (SF-2), and the new table cannot read a redacted value, so the email
was drawn by the screen and could no longer be searched, sorted, filtered or hidden; today the search matches emails.
What happens?

Answer: the table learns to read `S.Redacted(S.String)` as text, opened only in the browser to draw, search, sort and
filter it; People's row keeps the email redacted. "I chose; the agent recommended the same."

Rationale: search and sort by email come back as today, and SF-2 holds. Rejected: keeping the screen-drawn column,
which loses search and sort by email; an SF-2 exception, an exception to a law.

Reverse: a new decision.
