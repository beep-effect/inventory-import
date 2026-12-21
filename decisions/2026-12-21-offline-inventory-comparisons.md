---
type: Decision
title: "Keep the inventory fields Review compares for every accessible item"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the comparison fields for all items the operator can access, including costs and vendors. Show when they last synced and flag incomplete coverage."
  - "Keep only SKU and version. Flag possible matches offline and show exact differences after reconnect, keeping fewer business details on the device."
  - "Keep only the spreadsheet and edits. Check the file itself offline and leave all comparisons with inventory pending until reconnect."
recommended: "Keep the comparison fields for all items the operator can access, including costs and vendors. Show when they last synced and flag incomplete coverage."
answer: "Keep the comparison fields for all items the operator can access, including costs and vendors. Show when they last synced and flag incomplete coverage."
decides: explorations/local-first-import
---

# Keep the inventory fields Review compares for every accessible item

## Question

What should offline Review know about existing inventory? In the 25-row clean sample, one row is SHH-9574 at $12.33. If someone changed its cost, the app needs stored values to show that difference. All options recheck online before Confirm.

## Answer

I chose to keep the comparison fields for all items the operator can access, including costs and vendors. Show when they last synced and flag incomplete coverage. The agent recommended the same.

## Rationale

The [clean file](../apps/inventory/public/samples/items_clean.csv) has 25 rows. Its first item, SHH-9574, has a unit cost of 12.33 and two vendors. If the last copy has a different cost, the operator can see both amounts. A SKU and a version only show a possible match. Keeping the file alone postpones every comparison.

Use the [same comparison rules](../packages/catalog/domain/src/Review/Review.rules.ts) and keep each organization’s accessible items separate. Missing coverage cannot establish that a SKU is new. Show the last successful sync and any gap. Even a complete local copy can be stale, so the [fresh online check](2026-12-21-offline-import-scope.md) still precedes Confirm. This decision does not give the device permission to edit inventory.

## Reverse

A new decision can reduce the fields or leave comparisons until reconnect. Remove superseded local copies, revise the coverage message and check the same 25 rows against the server again.
