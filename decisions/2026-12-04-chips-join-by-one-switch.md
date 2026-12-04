---
type: Decision
title: "The filter chips join by one switch, all or any"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "One switch, all or any"
  - "Groups of chips"
  - "Always all"
recommended: "One switch, all or any"
answer: "One switch, all or any"
---

# The filter chips join by one switch, all or any

**Question.** How do the filter chips above the new data table join? Today's shared table and the Items page have
one join for all filters; the Signalt table always joins by "and". With "Category is any of supplies" and "Quantity
on hand is between 10 and 500" on the messy sample, all gives 4 rows of 155 and any gives 45.

**Answer.** I chose One switch, all or any. The agent recommended the same. The bar of chips is flat, and one
switch, "Show rows that match: all / any", joins every chip.

**Rationale.** It is one control a person reads at a glance, and what today's tables already offer. The stored
query stays the port's tree, so groups of chips can come later without a change of format. Groups, each with its
own join, put a tree on every table, and nothing in today's lists asks for it. Always all loses the "any" today's
tables have.

**Reversal.** A new decision that names groups or a single join; the chips are read from and written to the tree
in one module.
