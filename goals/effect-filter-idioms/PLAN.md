---
type: Plan
title: Effect filters implementation plan
description: The steering changes precede a partitioned repository audit, migration and verification.
---

# Effect filters implementation plan

The [goal](SPEC.md) defines acceptance. The base for the audit is main at `63467f26d`.

| # | Step | Status |
| --- | --- | --- |
| 1 | Establish trait wording and register the traits and approval. | done |
| 2 | Amend the Effect-first skill and implement and test the production idioms hook. | done |
| 3 | Run parallel Sol high audits over disjoint tracked source scopes and reconcile the inventory. | done |
| 4 | Migrate accepted sites and verify each group against existing behavior. | done |
| 5 | Reconcile remaining candidates, run repository checks and record publication evidence. | done |

## Current work

Benjamin approved the [three trait files](../../explorations/traits/decisions/2026-12-04-effect-filter-idioms.md) by dialog.

The [combined census](AUDIT.md) links all three site inventories and records the integration follow-up.

## Closing note

The [scope reports and combined census](AUDIT.md) record migrated and retained sites, behavior checks and verification. The audit records the partial local publication result. Hosted CI runs on the pull request.
