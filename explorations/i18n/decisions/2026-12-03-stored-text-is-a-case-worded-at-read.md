---
type: Decision
title: "D1 stores the case and its parameters, worded at read; rows already stored stay as written"
date: 2026-12-03
state: answered
reversal: "Add a column holding the sentence as shown; rows stored as cases can be rendered into it."
---

Question: what D1 stores from now on for Activity lines, row reasons, `how` and `basis`, and what becomes of the English rows already there.

Answer: new rows store the case and its parameters and are worded at read in the reader's language. Each Confirm, download and email records the locale and the catalog's hash, so what was shown can be rebuilt. Existing rows are not changed: they are shown as written, in English. "I chose; the agent recommended the same."

Rationale: it stops the hardest surface to retrofit from growing, and stored history is never rewritten. Rejected: storing the sentence as shown beside the case (prose kept twice), migrating old rows by parsing their English (it rests on the regular expressions this retires, and a misparse changes history), and keeping sentences with their language recorded (a Spanish reader gets other people's activity in whatever language it was written).
