---
type: Decision
title: "The verifier excuses only the edit checks its solver cannot settle, once the edit stories pass"
date: 2026-12-18
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "Keep the narrow exception"
  - "Remove it, find another way"
  - "Remove it only if CI is clean"
recommended: "Keep the narrow exception"
answer: "Keep the narrow exception"
---

Asked while the edit-invariants slice (catalog-31) was in review.

**Question:** EditItem now compares and merges the item's record as JSON text, through two checks the model's proofs
and search hold as opaque: whether an edit can be written, and whether it changes nothing. The search's solver makes up
bounded text that seldom reads as a record, so it can run out of refinements on those two checks and give up. Should the
search fail on that, or pass when real edit stories cover the cases?

**Answer:** I chose to keep the narrow exception; the agent recommended the same. The search passes over the solver's
unresolved questions only when every one of them is the library's exhausted refinement for exactly those two edit
checks, and only after the directed edit stories pass: an edit, a retry that records nothing, a second edit, and an
unwritable record refused with ItemChanged. Any other unresolved question, unreadable code, a broken rule, a missing
proof or a lock change still fails, and the unresolved reasons are logged on every run.
