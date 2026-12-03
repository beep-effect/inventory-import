---
type: Decision
title: "A branch changes a plan already on main only in its status cells and new rows"
date: 2026-12-03
state: answered
reversal: "Take the comparison with main out of the plan law; the status-cell rule stays."
---

Question: step 7's count failed again (4 of the 50 merges after step 10's merge, `6a1c34ad`), and in the 300 merges
after that window plans conflicted 18 more times: `goals/reference-grade/PLAN.md` 15 times (each lane added a
paragraph under step 6 and lowered "What is left, N places") and `goals/schema-and-unions/PLAN.md` three times (each
lane wrote its count and "Done in branch …" into the lanes table). The plan law reads only a table's status column.
How should plans stop conflicting?

Answer: the plan law is compared with main. Against where the branch left main, a branch may change a row of a plan
already there only in its status cell, and may add rows; counts, totals and a lane's notes go in
`history/<date>-<lane>.md`. "I chose; the agent recommended the same."

The law covers a plan's prose too: a line of a plan already on main is not changed, and no paragraph is added to it.
The orchestrator answered this part (2026-12-03) from the wording of the answer above, which put "counts, totals and
lane notes" in `history/`: 15 of the 18 conflicts were prose, out of a rows-only law's reach.

A plan's owner still reshapes it: a branch whose changed files are all Markdown (a closing note, a new blocker, a
re-planned step) is not compared, and the refusal says so.

Rationale: [the one-word decision](2026-11-29-plan-status-one-word.md) already sends counts and findings to
`history/`; reference-grade and schema-and-unions put them in the plan anyway, where the law did not look. Rejected:
the rule written as practice only (nothing holds it), and the goal accepted on the clean merges since 2026-12-01
13:42 (the next goal with parallel lanes conflicts again).
