---
type: History
title: Two reviewers after the catalog screen move
description: The comparison, browser journey and CI selection run together after UI grammar step 12 merged.
---

# Two reviewers after the catalog screen move

The base was `8fb558dea152bd233ea8c5aa1e6472b5d70b17f1`, the merge of
[UI grammar step 12](https://github.com/beep-effect/inventory-import/pull/1022).
The [fold comparison](../../../packages/catalog/web/test/Review/ReviewModelFold.fold.test.ts) now describes the
fallback region and the modeled Review screen as they run. One case covers a group undo after a colleague's
edit. The other covers a row undo while a later group is still in force. All 13 cases in that file passed.

Chromium 158 ran the two-reviewer journey on this checkout's local two-Worker stack. Dana accepted the category
for Rubber Storage Bin and Oak Stool. Marcus changed the date on Rubber Storage Bin. After Dana undid the group
her screen said “Row 135 was changed by Marcus Oyelaran and stays”. Both reloaded screens kept Marcus's date,
attribution and the category fix on that row. Both showed the category fix removed from Oak Stool.
The [earlier control](2026-12-03-review-after-the-screen-move.md) holds the wrong row in the notice against the
right values on both screens.

All 39 [CI selection tests](../../../packages/tooling/tool/cli/test/CheckProfile.test.ts) passed. The
[Verify guide](../../../docs/verify.md) describes the shipped undo path. Step 6 requires a closing revision, a
full local gate, hosted CI on that revision and an evidence-backed score for each measure.
