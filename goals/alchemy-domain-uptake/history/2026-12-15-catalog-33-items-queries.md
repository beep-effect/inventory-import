---
type: History
title: "catalog-33 and catalog-34: the Items page as queries, 2026-12-15"
description: "The second pull request of move 4: ItemsPage, ItemFacets and ItemsBySku over the rows ItemRows writes, GET /items removed, the one-time seed of the items stored before the model, and what of its checks is covered and what waits."
---

# catalog-33 and catalog-34: the Items page as queries

The second pull request of move 4. Nothing was run on the workstation (no local checks); hosted CI is the check.

## Built

- **The queries.** `ItemsPage` (input: `ItemQuery`'s fields; success: `ItemPage` with its total and page count),
  `ItemFacets` and `ItemsBySku` (paged by a cursor that is the last SKU of a page; 50 a page, at most 500). Each has
  `middleware: [Session]`, `waitsFor: [ItemRows]`, rejects `StorageUnavailable`, and takes the organization from
  `CurrentActor`. All three are on `CatalogMemberApi`. They read the port `ItemPages`: on D1 `ItemPagesD1`, over the
  `itemRow` table, with the same SQL as today's page (moved into `internal/itemPageReads.ts`, which both the `item` table
  and the `itemRow` table now answer from), in memory `ItemPagesMemory`, over the twin of the item rows.
- **What the rows now hold.** `ItemRowWrite.Created` carries the commit's time; `itemRow` gains `createdAt` and
  `revision` (1 on a create, one more on each later write), an index on the organization, the SKU under `NOCASE` and
  the instance, and its own trigram search table `itemRowSearch` with three triggers. `ItemRowsLive` is at version 3.
  Migration `20261215061605_item_row_pages`: it empties `itemRow`, `itemRowCopy` and the `ItemRows` markers, so the
  rows are written again from the events.
- **GET /items is gone.** `itemsEndpoints.list` and its contract endpoint are removed. The tests that read what an
  import stored read `ImportStore.items` (the `item` table that endpoint answered from) through `storedItems` and
  `storedOfActor`; the stack test counts with the facets. `GET /items/page` and `/items/facets` stay for the screens
  (web-29 to web-32).
- **The seed.** `SeedItems.handler.ts`, a step on the model's side: for each item that `ItemsBeforeTheModel` lists
  (on D1, the `item` rows whose SKU has no `itemRow` in their organization), `CreateItem` is sent as the member who
  confirmed its import, under the version that confirm's create would have given it, then `EditItem` for its aisle
  label. The command ids are made from the item's own id, so a second run changes nothing. It is not wired to a
  trigger yet.

## Checked by

- `Item.story.test.ts`: a story with a `Story.query` step for each of the three queries on the memory host (another
  organization's item is in no answer; a cost filter; a page of one by SKU and its cursor).
- `ItemQueries.api.test.ts`: through `CatalogMemberApi` in process, each organization is answered only its own items
  by each query, and nobody signed in is refused `NotSignedIn` by each. A page asked with an `EditItem` receipt shows
  the edit.
- `ItemPages.slow.test.ts`: 120 items on D1 and in memory; a filter that 45 pass, by name, three pages of 20, the same
  rows in the same order with the same total and page count; the facets equal; the walk by SKU equal.
- `QueryPlans.slow.test.ts`: the default order both ways and the walk by SKU read off `itemRow_org_sku` with no sort.
- `SeedItems.test.ts`: the seed on the memory host, with one item the model already held, then a second run.
- `Annotations.test.ts` and `CatalogApi.api.test.ts` count the three queries.

These are tests, not proofs: a query has no rule the prover reads, and no rule, lock or mutant changed.

## Waits

- The facets over the messy sample adding to 155, and a page asked with an `EditItem` receipt on D1: both need the
  model hosted on D1, and are not written.
- A trigger for the seed (a step at deploy, or an operator command), host-24's.
- web-29 must land with web-31: the page's item ids (`itemIdOf`, from the instance) and its revisions now come from
  the model, not from the `item` table.
