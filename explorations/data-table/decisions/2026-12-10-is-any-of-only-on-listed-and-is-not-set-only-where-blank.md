---
type: Decision
title: "Is any of is offered only on listed properties and is not set only where a blank can occur"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep as built: \"Is any of\" only on listed properties; \"is not set\" only where a blank can occur."
  - "Offer both on all columns."
recommended: "Keep as built: \"Is any of\" only on listed properties; \"is not set\" only where a blank can occur."
answer: "Keep as built: \"Is any of\" only on listed properties; \"is not set\" only where a blank can occur."
---

# Is any of is offered only on listed properties and is not set only where a blank can occur

Rules R20 and R21: the Filter menu offers "is any of" / "is none of" only where a property lists its allowed values
(People `role`, Result `status`, Match `how`), and offers "is not set" / "is set" only where a blank can occur
(People `email` and `joined`, Result `reason` and `sku`, Match `fileColumn`).

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep R20 and R21 as built.

Rejected: offering both operators on every column, which would show empty-set pickers for free-text fields and
unreachable "is not set" options on required columns.

To reverse: widen operator eligibility in `QueryEdit.rules.ts`, in a new decision that supersedes this one.
