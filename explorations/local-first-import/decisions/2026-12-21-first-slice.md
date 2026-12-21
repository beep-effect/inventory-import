---
type: Decision
title: "Prove a new CSV through a saved offline Review before connecting the replica"
date: 2026-12-21
state: answered
chose: orchestrator
asked: delegated
options:
  - "Budget up to four small pull requests for an isolated local CSV journey and restart proof"
  - "Start with the PostgreSQL mirror before a file can reach Review offline"
  - "Deliver the complete offline and reconnect experience in one change"
recommended: "Budget up to four small pull requests for an isolated local CSV journey and restart proof"
answer: "Budget up to four small pull requests for an isolated local CSV journey and restart proof"
---

# Prove a new CSV through a saved offline Review before connecting the replica

## Question

What is the first useful goal and where should it stop?

## Answer

Under [Benjamin’s delegation](../CAPTURE.md), the agent chose the first option. Seed `offline-import-draft` after brief confirmation. Give it up to four small pull requests for an internal local-only journey. Prepare one signed-in editor, disconnect, open from a closed browser, check automatic matching with the clean CSV, then rename only its SKU heading in a test copy and match that column manually. Edit one row and reopen Review with both the mapping and the edit intact. Keep comparison coverage explicitly incomplete. No sharing or Confirm in this rehearsal. Keep it out of the normal operator path.

## Rationale

The [current file flow](../research/01-import-today.md) depends on the server before Match. A mirror alone leaves that dependency intact. One change spanning the reader, access, database, relay and delivery makes a lost edit hard to locate. The local journey exercises the riskiest browser boundaries while the normal importer still works.

This is a proof on synthetic local accounts. The [operator scope](../../../decisions/2026-12-21-offline-import-scope.md) still includes XLSX, full comparisons, automatic staging and a fresh online Confirm. Gate general availability on those later proofs. If the budget is spent, record what failed and reshape before adding more scope. [No deployments](../CAPTURE.md).

## Reverse

Move a later capability first only with a replacement milestone that names the same operator risk, a bounded cost and a runnable proof. Preserve the offline draft and existing online path during any transition.
