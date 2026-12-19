---
type: History
title: Access host verification and merge
description: Paired readings, the operator email decision and inventory changes at the host merge.
---

# Access host verification and merge

[PR #2142](https://github.com/beep-effect/inventory-import/pull/2142)
passed all four required checks at `c9d8a615a9` and merged as
[`b756606f72`](https://github.com/beep-effect/inventory-import/commit/b756606f720cb1741976663f8e6f4d5120016e95).
The last review ran for 22 minutes 48 seconds and made 18 reader calls.
All 291 source and target hashes and 917 block hashes and verdict pairs
matched. Both issuer selection and directory capture cleared. No new
findings or missing companion directions appeared.

The raw report returned exit 1 with one escalation. Both readers asked
for a link to the vendored `EmailString`. The [earlier decision](2026-12-17-access-host.md#six-reader-decisions)
applies to the reviewed `namesOperator` block with SHA-256
`438242b59218c32b5b22a3f2d0831cd8c3861deb5c5f274873ebb8517561778c`.
Keep the self-contained comparison because the refreshed target index
excludes that declaration and the trial link failed. Preserve the reader
votes and check the target again during final reconciliation.
The local archive of receipts and the run log has SHA-256
`92d7236b520356ca1cd8c38cd7907486e9e945a08158d48eee99aacd84d04aa7`.

## Inventory at the merge

The inventory covers 56,845 items across 7,232 modules and 120 owners,
with 133 exclusions. The four remaining alias diagnostics all concern
Bombadil properties re-exported in the import screen scratchpad.

All 917 reviewed host blocks survived in their original files. Of those,
915 kept both their IDs and hashes. The new comment on `perRequest` in
`TrialSignIn.route.ts` shifted two private block IDs. It explains why the
browser adapter opens a connection for each request. This was the only
changed file among the 291 sources and targets. Recheck the batch of 20
previous items plus that new block. The host now has 918 items in 165 modules.

The domain now has 802 items. The two additions are `CodeKind` and
`CodeKind.Encoded` in `SignInCode.value.ts`. Four sources and 20 other
targets changed, affecting 38 batches of 246 previously reviewed items.
The contract still has 173 items. Two source changes affect four batches
of 24 items. Refresh those readings during final reconciliation.

The access web review starts with 1,013 items in 228 modules.
