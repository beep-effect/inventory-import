---
type: Decision
title: "Rows that share a SKU name their group"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Group the rivals"
  - "Group, and flag a huge group"
  - "Cap the group size only"
  - "Leave it, keep the test out"
recommended: "Group the rivals"
answer: "Group the rivals"
---

# Rows that share a SKU name their group

## Question

A review gave every row the id of every other row with its SKU, and the review screen looped over that list
for each row. The cost grew with the pairs of rows. A file may hold 50,000 rows, so a column such as "TBD" on
every row, mapped as SKU, meant about 2.5 billion ids and a review that could not finish. The sample files have
at most 2 rows on one SKU. A test of 300 rows on one SKU counted 89,700 ids in hosted CI
([#2088](https://github.com/beep-effect/inventory-import/pull/2088)). How should a review handle thousands of
rows that share one SKU?

## Answer

Benjamin chose "Group the rivals" on the agent's recommendation. Each row points at its SKU group, and the
review holds each group's row ids once. The screen works out a group's standing once. The person sees what
they saw before, Keep included. No stored data changes.

## Rationale

- It removes the defect without changing a word or a count on screen.
- "Cap the group size only" needs a threshold, changes what such files show and leaves smaller groups
  quadratic.
- A notice that one SKU sits on a great many rows may still be worth having. It is a separate product
  decision with its own threshold and wording, and it is not taken here.

## Reversing it

Record a new decision. A cap or a notice can be added on top of the grouped shape without undoing it.
