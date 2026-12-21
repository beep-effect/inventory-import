---
type: History
title: Checking the second import and take-back against the stored rows
description: The December 21 checks on main for tests-17, tests-24 and tests-25.
---

# Checking the second import and take-back against the stored rows

On December 21 I ran the following suites on main at `10e66d71ef`.

## The messy sample (tests-25)

All three tests in [ImportsTwin](../../../apps/inventory/test/server/ImportsTwin.test.ts) passed.
The in-process Api test compared each confirmation event with the Result query after its receipt
and read the items in memory.

| Import | Created | Updated | Already present | Left out | Stored after confirmation |
| --- | ---: | ---: | ---: | ---: | ---: |
| First | 155 | 0 | 0 | 45 | 155 |
| Second | 1 | 0 | 155 | 44 | 156 |

Taking back the first import removed 155 items. The event reported zero kept, restored or kept
after replacement. The Result query reported 155 taken back. The only remaining row belonged to
the second import.

## Long cells (tests-24)

All three [LongReasons](../../../apps/inventory/test/server/LongReasons.slow.test.ts) tests passed
on local D1. The model test read counts and outcomes after the write receipt. The reason for the
4,000-character category quoted its first 80 characters and still named the bad unit. The SKU and
name in the full-cell case each kept all 32,767 characters.

The [November 22 decision](../../../explorations/alchemy-domain/decisions/2026-11-22-start-model-storage-empty.md)
starts model storage empty. That removed the migration case from the D1 suite. Its legacy text
assertion checks a short literal. The host still checks oversized stored reasons directly. All 30
tests in [OutcomeRows](../../../packages/catalog/host/test/OutcomeRows.property.test.ts) passed.
One property generated 300 cases and checked that the decoder keeps each problem's sentence
while shortening long quoted cells when the reason exceeds the limit.

## The Review queue (tests-17)

All 36 tests across `DraftModel`, `ReviewActQueue`, `QueuedReviewAct` and
[ReviewActQueue.property](../../../packages/catalog/web/test/Draft/ReviewActQueue.property.test.ts)
passed. The property exercises one tab, two tabs for the same person and two people against
the catalog in memory. It checks where each pressed act went and the order of the accepted acts.
This run covered those four suites only.
