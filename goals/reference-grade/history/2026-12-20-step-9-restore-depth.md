---
type: History
title: "Take-back restored the original item after twelve replacements"
description: "Step 9 finding 6 reproduced in D1 and memory. Two rows trying to replace one stored SKU in the same review both waited."
---

# Take-back restored the original item after twelve replacements

I reproduced [finding 6](../PLAN.md#step-9-known-wrong-or-missing) on `5fec8fc1f2`.
The [take-back test](../../../packages/catalog/host/test/TakeBack.slow.test.ts) stored an item,
then replaced it on rows 2 through 13 of another import, reopening the import between confirmations.
In both local D1 and memory, taking back all twelve left the replacement from row 3 at revision 3.
Both stores stopped after ten passes.

Each confirmation can save one previous version of an item. D1 now makes one restore pass for each
confirmation in the request, in the same transaction. Memory walks the confirmations it marked.
The revision checks still protect later edits. Both stores returned the original item, marked all
twelve rows taken back and recorded one history event with twelve restored and zero kept.

The [review test](../../../packages/catalog/domain/test/StoredValuesSaid.test.ts) gave two rows
different names for the same stored SKU and chose Replace on both. The first row alone was ready
to update. Together both waited with a clash and neither was ready.

The host and domain type checks passed, as did 28 host tests and 25 domain tests.
The D1 batch grows by two statements per confirmation. This verifies twelve replacements locally.
Retiring the old D1 path remains part of [Alchemy adoption](../../alchemy-domain-uptake/PLAN.md).
