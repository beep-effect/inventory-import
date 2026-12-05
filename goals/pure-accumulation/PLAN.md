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
| 3 | Migrate traversal builders and verify semantics and costs. | doing |
| 4 | Distill observed cases into a trait and record Benjamin's approval. | done |
| 5 | Reconcile the final census and bring the single pull request to mergeability. | todo |

## Decisions

On 2026-12-04 Benjamin chose traversal results, including tests and tooling. Inventory callback recorders, caches and lifecycle state with reasons for retaining them. A callback inside a synchronous traversal can still build a single result.

Benjamin also included effectful result builders. Sequential traversal, failure timing, resource lifetime and returned values must survive the change.

The [baseline inventory](INVENTORY.md) assigns 568 candidate files to the 21 module reviewers.

The [approved trait](../../.agents/traits/derive-traversal-results.md) and the source changes are in [PR 1204](https://github.com/beep-effect/inventory-import/pull/1204). The workstation compute constraint moves integrated verification to hosted CI.

[Usage notes](USAGE.md) connect the module reviews to the approved trait. The [review projection](history/2026-12-05-facet-widths.md) and [tag traversal](history/2026-12-05-tag-traversal.md) notes record integration work after the initial reviews.
