---
type: History
title: Item edits predicted against the memory host
description: The catalog-31 property compares a write, an identical retry and a stale edit with what the host records.
---

# Item edits predicted against the memory host

On December 21 the [item query suite](../../../packages/catalog/domain/test/ItemQueries.api.test.ts)
ran 60 generated edits against a fresh memory host for each case. Each run started with one creation
of BLT-0042. Three presses had different command IDs and named the same original item version.

- The first moved the item to A-12 with the generated values. The host recorded the predicted event.
- The second repeated those values and aisle. It recorded no event and left the stream version alone.
- The third asked for B-13. The host returned the predicted `ItemChanged` rejection and kept the item intact.

The test compares the whole event list and folded state on success. Advancing only the prediction's
stream version by one made the event comparison fail. After restoring the actual version, all 37 tests
in the item query, edit property and item story suites passed. This covers the memory host. It leaves
the D1 projection and the browser's delivery of a press to their own checks.
