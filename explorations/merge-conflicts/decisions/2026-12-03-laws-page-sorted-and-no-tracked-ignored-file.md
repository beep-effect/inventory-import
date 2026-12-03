---
type: Decision
title: "docs/laws.md's list of laws is sorted, and no file .gitignore names is tracked"
date: 2026-12-03
state: answered
reversal: "Drop the order check of docs/laws.md and the tracked-ignored check; the files stay as they are."
---

Question: two more causes conflicted once each in step 7's window: `docs/laws.md`, where two new laws added their
paragraphs at the same place of its list, and a generated `Encoded.types.test.ts` committed though `.gitignore` names
it (#488 stopped tracking it while #491 changed it). What should be done about them?

Answer: two small checks. `docs/laws.md`'s list of laws is in the order of its laws' names, and `docs:check` refuses
it out of order, as the commands page's tables are; and `git ls-files -ci --exclude-standard` must print nothing, so a
file `.gitignore` names is never tracked. "I chose; the agent recommended the same."

Rationale: a sorted list sends two new laws to two places unless their names sit side by side; a tracked ignored file
is a generated file two lanes both rewrite. Rejected: generating `docs/laws.md` from each law's own row (the fuller
fix, more work for one conflict in 350 merges), and leaving both.
