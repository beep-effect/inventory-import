---
type: Decision
title: "aria-sort sits on the first sort key's heading only"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep as built: aria-sort sits on the first (primary) sort key's heading only (matches WAI-ARIA)."
  - "Put aria-sort on all sorted headings."
recommended: "Keep as built: aria-sort sits on the first (primary) sort key's heading only (matches WAI-ARIA)."
answer: "Keep as built: aria-sort sits on the first (primary) sort key's heading only (matches WAI-ARIA)."
---

# aria-sort sits on the first sort key's heading only

When a table is sorted by more than one column (via the Sort menu on People, Result, or Match), only the primary
(first) sort key's column heading carries `aria-sort`, matching the WAI-ARIA authoring guidance that at most one
column in a table should set `aria-sort`.

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep this rule as built.

Rejected: setting `aria-sort` on every sorted heading, which violates the WAI-ARIA recommendation for single-column
`aria-sort`.

To reverse: set `aria-sort` on every active sort heading in `HeldTable.component.tsx`, in a new decision that
supersedes this one.
