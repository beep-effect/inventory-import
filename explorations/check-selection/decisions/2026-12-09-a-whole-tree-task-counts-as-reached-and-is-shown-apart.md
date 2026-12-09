---
type: Decision
title: "A whole-tree task counts as reached and is shown apart"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "Reached, shown apart"
  - "Irrelevant until given inputs"
recommended: "Reached, shown apart"
answer: "Reached, shown apart"
---

# A whole-tree task counts as reached and is shown apart

## Question

Some tasks read the whole tree: the root laws listed by name as reading everything took 4 to 9 minutes on each documents-only pull request of [report 05](../research/05-what-twenty-merged-pull-requests-ran.md). How does the report count them?

## Answer

Benjamin chose "Reached, shown apart"; the agent recommended the same (dialog, 2026-12-09).

A task listed by name as reading everything is reached by every change, so its minutes are not irrelevant. The report prints them in a column of their own, and the 5-minute line for a documents-only change bounds them.

## Rationale

Counting them as irrelevant until each has inputs would force every such law to be split, and the 10% line could not be met while one remains. A column of their own keeps the list in sight without making the number unreachable.

## How to reverse it

A new decision that counts the column against the line.
