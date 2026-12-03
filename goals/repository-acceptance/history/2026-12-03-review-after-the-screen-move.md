---
type: History
title: The two-reviewer check after the Review and Items moves
description: The row named by the undo notice, what both reviewers saw after reload, and the checks on the local Catalog model.
---

# The two-reviewer check after the Review and Items moves

The base was `16d187f515afe61505d9f62836e314efef201254`, after the Review and Items moves. The app CLI's
journey ran on the checkout's local two-Worker stack in Chromium 158. Dana accepted the category for Rubber
Storage Bin and Oak Stool. Marcus changed the date on Rubber Storage Bin. Dana undid the group and saw
“Row 135 was changed by Marcus Oyelaran and stays”. Both reloaded screens kept Marcus's date, his name and the
category fix on Rubber Storage Bin. Oak Stool lost the fix.

The previous judge accepted the same notice naming row 172, Oak Stool, with both reviewers' row readings still
correct. The regression test failed against that judge. The corrected judge reported the expected and observed
rows. All four journey tests, all 13 cases in the fold comparison file and all 38 CI selection tests passed.

For Alchemy Move 3 host-17, the ModelWorker bundle built by that local journey exported separate Durable Object
classes named `Catalog.CreateItemsWorkflow` and `Catalog.TakeBackItemsWorkflow`. Those are the two sagas
registered in [Catalog](../../../packages/catalog/domain/src/Catalog.model.ts). The
[local stack test](../../../apps/inventory/test/stack/Stack.slow.test.ts) also passed its messy-sample confirm
case. It waited for the model's `ItemsWritten` event, read the projected counts (155 created, 45 skipped, 200
rows) and checked the stored SKUs through the site. This run exercised the create saga. It did not run a take-back
or read the deployed Worker.

The [Verify guide](../../../docs/verify.md) now distinguishes the modeled Review screen's undo from the fallback
region's undo. Once ui-grammar step 12 releases the catalog web package, update the corresponding comments in the
[fold comparison](../../../packages/catalog/web/test/Review/ReviewModelFold.fold.test.ts). The final rating still
requires the full gate and hosted CI on the closing revision.
