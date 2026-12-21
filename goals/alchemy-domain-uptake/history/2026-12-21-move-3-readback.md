---
type: History
title: Checking the first 155 items before the move 4 editor
description: A retrospective run of the move 3 Confirm path on a fresh local database and the matching checks for moves 4 and 5.
---

# Checking the first 155 items before the move 4 editor

On December 21 I checked out [cbd7d7c61d](https://github.com/beep-effect/inventory-import/commit/cbd7d7c61d40f59b374753c5a5f8b28d68d95c7b)
in a clean detached worktree. It contains the move 3 Confirm change from #1774 and is the first
parent of the move 4 EditItem merge (#1777). I installed from the frozen lock and started
`bun run beep infra dev` with no existing local state. The local site used port 1341.

## One import on fresh D1

Chromium 159 showed zero items. A read-only query counted zero rows in each of `item`, `itemRow`
and `importDraft`. I ran `bun run beep app journey import-sample --origin http://localhost:1341`.
Review showed 155 ready, 24 needing a decision and 21 that could not be imported. I let the
journey press Confirm once.

The journey failed its 60-second wait for the Result heading. During the write I counted 64
projected rows and zero item records. At 09:43:19 UTC both tables held 155 rows. I opened
Items in a separate browser and followed the file link under Imported before to read Result
for the same import. No second upload or retry of Confirm was needed.

| Observation | Count |
| --- | ---: |
| Result, imported | 155 |
| Result, not imported | 45 |
| Result, already there | 0 |
| Result, all rows | 200 |
| Items | 155 |
| D1 import drafts | 1 |
| D1 items and projected rows | 155 each |
| Joined rows and distinct matching SKUs | 155 each |

I used the [move 4 join](2026-12-20-move-4-live.md#one-fresh-import) with
`count(distinct i.sku)` beside `count(*)`. It matched organization, import, source row,
source part and SKU. Both counts still read 155 after I reopened Result at 09:45:06 UTC.

The screenshots and readouts remain in the local move-three-fresh worktree under
`.scratch/shots/verify-import` and its `readback` directory. This check verifies agreement
after the write settled. The original journey timeout remains a failure.

## Later moves

The [move 4 run](2026-12-20-move-4-live.md) at `122edd2866` and the
[run after the move 5 changes](2026-12-21-catalog-verification.md) at `1bbbcffe89` each
started empty and independently observed 155 on Result, in Items and in both tables.
