---
type: Plan
title: Schema ownership migration plan
description: Record architecture choices, inventory and migrate consumers in parallel, then enforce and verify the result.
---

# Implementation plan

| # | Step | Status |
| --- | --- | --- |
| 1 | Settle ownership, scope and naming against concrete uses. | done |
| 2 | Inventory tracked sources, classify candidates and collect unique tells. | done |
| 3 | Migrate by owner and update every caller, including tests. | done |
| 4 | Turn verified tells into deterministic checks with positive and negative fixtures. | done |
| 5 | Reconcile the standard, skills, edit hook and advisory trait. | done |
| 6 | Repeat the census, run behavioral and publication checks and establish merge readiness of the single PR. | doing |
