---
type: Decision
title: "\"Why flagged?\" keeps no tick box"
date: 2026-12-03
state: answered
---

Line 3 of `DECISIONS.md`'s "Known wrong or missing", in step 9 of this goal. Asked by dialog through the orchestrator,
the recommended option first.

**Question:** "Why flagged?" asks about the rows that the view, the problem kind and the search narrow the review
table to. There is no tick box for picking rows one at a time. Should one be added?

**Answer:** I chose to accept it as it is; the agent recommended the same. No tick box.

**Why:**
- The view, the problem kind and the search already narrow the rows, and the panel lists up to 100 of them in full.
- The panel only reads; it changes no row, so nothing about the person's data turns on which rows it reads.
- Rejected: a tick box per row after ui-grammar step 12. A new selection state on the review table, with its phone
  and keyboard behaviour to design, for a question the search already answers (rows 92 and 103 alone are a search
  that matches only them).

**Where:** `WhyFlagged.tsx` in `@inventory/review`. Row 3 of [step 9](../PLAN.md#step-9-known-wrong-or-missing).
