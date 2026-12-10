---
type: Decision
title: "Under a facet, only a pure-property condition is the facet's own choice"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep as built: only a condition every leaf of which names the property is dropped as the facet's own choice; mixed multi-property conditions stay in other-filter counts."
  - "Drop any branch mentioning the property."
recommended: "Keep as built: only a condition every leaf of which names the property is dropped as the facet's own choice; mixed multi-property conditions stay in other-filter counts."
answer: "Keep as built: only a condition every leaf of which names the property is dropped as the facet's own choice; mixed multi-property conditions stay in other-filter counts."
---

# Under a facet, only a pure-property condition is the facet's own choice

In `Facet.rules.ts`, `withoutProperty` drops a condition when computing a facet's "rows the other filters leave" count
only when every leaf of that condition names the facet's property. A mixed condition naming several properties remains
among the other filters. People (`role`), Result (`status`), and Match (`how`) all offer quick facets alongside the
Filter menu.

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep this rule as built.

Rejected: dropping any compound branch that mentions the property, which would also discard constraints on other
columns inside the same branch and over-report facet counts.

To reverse: widen `withoutProperty` in `Facet.rules.ts` to prune mixed branches, in a new decision that supersedes this
one.
