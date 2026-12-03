---
type: History
title: "Step 5, catalog-contract's unchecked ledger emptied"
description: How catalog-contract's two unchecked places took their checks back in step 5 of reference-grade, and why neither refuses anything new.
from: goals/reference-grade
---

# Step 5: catalog/contract, 2026-12-03

Two places, each now a `make` with its checks on:

- `StoredItem.fieldsOf` (`src/Item/values/StoredItem.value.ts`): an item's fields without its id, creation and
  revision, as `ItemFields`. `StoredItem` is built from `ItemFields.fields` and `ItemFields` adds no check over the
  struct (`onePreferredAtMost` is `toWrite`'s alone), and every stored item is read through `S.toType(StoredItem)`
  (`StoredItemFromRow`), so the fields always pass. Its callers are catalog-domain's confirm digest and in-memory
  steps.
- The generated decisions of `RowDecision`'s arbitrary (`src/Import/values/RowDecision.value.ts`): the undone fields
  are the drawn ones not accepted (`undoneOnly`), so no field is both accepted and undone and the parts' check holds.
  Only the property tests draw these.

No refusal moves. The package's `ledgers/unchecked.json` is gone.

Checked: `@inventory/catalog-contract`'s type-check and its 272 tests, `@inventory/catalog-domain`'s 651 tests (the
callers of `fieldsOf`), and `bun run unchecked:check`. Nothing a person sees changed.
