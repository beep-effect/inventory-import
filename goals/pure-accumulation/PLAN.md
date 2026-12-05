---
type: Plan
title: Pure accumulation migration plan
description: Census, module reviews, migrations, trait and evidence for the single pull request.
---

# Pure accumulation migration plan

The [goal](SPEC.md) was opened at base `584960253`.

| # | Step | Status |
| --- | --- | --- |
| 1 | Inventory seeds and writes across owned source and classify the operations. | done |
| 2 | Review each requested module against the inventory and synthesize site-level choices. | done |
| 3 | Migrate traversal builders and verify semantics and costs. | done |
| 4 | Distill observed cases into a trait and record Benjamin's approval. | done |
| 5 | Reconcile the final census and bring the single pull request to mergeability. | done |

## Decisions

On 2026-12-04 Benjamin chose traversal results, including tests and tooling. Inventory callback recorders, caches and lifecycle state with reasons for retaining them. A callback inside a synchronous traversal can still build a single result.

Benjamin also included effectful result builders. Sequential traversal, failure timing, resource lifetime and returned values must survive the change.

The [baseline inventory](INVENTORY.md) assigns 568 candidate files to the 21 module reviewers.

The [approved trait](../../.agents/traits/derive-traversal-results.md) and the source changes are in [PR 1204](https://github.com/beep-effect/inventory-import/pull/1204). The workstation compute constraint moves integrated verification to hosted CI.

[Usage notes](USAGE.md) connect the module reviews to the approved trait. The [review projection](history/2026-12-05-facet-widths.md) and [tag traversal](history/2026-12-05-tag-traversal.md) notes record integration work after the initial reviews.

## Closing note

The 21 module reviews cover 568 candidate files. The second census and integration review account for helper-built results and changes that landed during the migration. The final source diff retains iterator stacks for stack-safe walks, visited sets for cycle detection, and caches and callback recorders with lifetimes beyond one result. The [inventory](INVENTORY.md) records the scope and the [usage notes](USAGE.md) explain how to preserve ordering, failure timing and construction cost.

The implementation at `75f26cdbc` passed the hosted root and documentation laws, package checks and tests, catalog screens, model proofs, and the model mutation sample. Both required checks passed and every review thread was resolved. The Fallow audit also passed. [Hosted verification](https://github.com/beep-effect/inventory-import/actions/runs/47510598750) and [Fallow audit](https://github.com/beep-effect/inventory-import/actions/runs/47510598822/job/145644729117).
