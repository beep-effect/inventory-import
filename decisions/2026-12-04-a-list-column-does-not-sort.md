---
type: Decision
title: "A list column does not sort"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "No, as today's"
  - "By how many it holds"
  - "By its first value's words"
recommended: "No, as today's"
answer: "No, as today's"
---

# A list column does not sort

**Question.** Tags, Dimensions and Vendors hold a list or a group of fields, and the new table offers no Asc or
Desc on them, as today's Items table offers none. Every other type sorts. Should a list column sort?

**Answer.** I chose no, as today's. The agent recommended the same. Every type that holds one value sorts; a list
and a group of fields do not, and their heading stays a plain label.

**Rationale.** A list has no one order of its own, and a person filters by a tag instead. Sorting by how many a
row holds, or by its first value's words, would give an order nobody asked for: the first tag is whatever the file
listed first.

**Reversal.** A new decision that names an order for a list; it is one policy, `orderable`.
