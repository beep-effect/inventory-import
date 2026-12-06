---
type: Decision
title: "The table reads the time from a clock atom"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#3
options:
  - "A clock atom"
  - "Read once at load"
recommended: "A clock atom"
answer: "A clock atom"
---

Question: the table reads the clock while it draws cells (`readerSettings`), for words such as "in 2 hours" and
"yesterday", and the waits law refuses reading time there. How does the table get the time?

Answer: from a clock atom: time is read in one known place that updates, and a test can fake it. "I chose; the agent
recommended the same."

Rationale: relative times stay current in a long session, and the time has one source. Rejected: reading once at
load, which lets "in 2 hours" go stale on a page left open.

Reverse: a new decision.
