---
type: Decision
title: "A plan's status cell is one word; a lane's notes are its own history file"
date: 2026-11-29
state: answered
reversal: "Remove the law; cells take prose again."
---

Question: the rule for `PLAN.md` status tables, where several lanes rewrite one cell with counts and pull request
numbers (`goals/quality/PLAN.md` conflicted 9 times, `goals/module-kinds-everywhere/PLAN.md` 8).

Answer: a row's status is `todo`, `doing` or `done`, changed when a step starts and when it ends. Counts, pull
request numbers and what a lane found go in `history/<date>-<lane>.md`, one file a lane. A law refuses a status cell
longer than the word and a link. "I chose; the agent recommended the same."

Rationale: beep-effect has `history/` and still writes progress into the cell; this goes one step further. Rejected:
one file per step with a rendered table (every plan reshaped, and not readable in one file on GitHub), and leaving
plans alone (they stay the third most frequent conflict).
