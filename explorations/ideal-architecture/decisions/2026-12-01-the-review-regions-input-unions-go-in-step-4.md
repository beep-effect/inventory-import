---
type: Decision
title: "The review region's input unions go in step 4"
date: 2026-12-01
state: answered
---

Census lines 15 and 16 of [schema-and-unions](../../../goals/schema-and-unions/census/review.md) turn two hidden sums
in the review region's input into unions. `ReviewRow`'s `stored`, `blocked`, `leftOut` and `problem` become one
`standing` union. `Problem`'s `fix`, `choices`, `ask` and `column` become one `answer` union. The callers that build
them are catalog-web's `ImportReview.rules.ts`, the app's two gallery screens and about 100 `ReviewRow.make` and
`Problem.make` calls in tests. Nothing stored or sent changes, and nothing on screen. Asked by dialog on 2026-12-01.
I chose the option the agent recommended.

- Question: where does this change go?
- Answer: "In step 4's PR (Recommended)". All 56 lines of `packages/review` close in one pull request, before
  ui-grammar's step 10 moves the review files into module folders. The pull request is bigger and merges later.
- What happens to the person's data: nothing. The input is built in memory and never stored.
- Rejected: a follow-up pull request after ui-grammar's step 10 (two passes over the same callers). Keeping the input
  as it is and deriving the cases inside (a caller could still hand in contradictory fields, such as `stored` with a
  problem).
- Where: step 4 of the goal's [PLAN.md](../../../goals/schema-and-unions/PLAN.md).
- Reverse: put the flat fields back on `ReviewRow` and `Problem`, and derive the cases inside the region.
