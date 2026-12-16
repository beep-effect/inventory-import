---
type: History
title: "web-29 to web-32, catalog-34, host-24: the Items screens on the model, 2026-12-15"
description: "The third pull request of move 4: the Items page and its filters read ItemsPage and ItemFacets, an edit is EditItem, the page is asked again when an import's items are written or gone, the two HTTP reads removed, and the seed of the items stored before the model run from the model Worker's cron."
---

# web-29 to web-32, catalog-34, host-24: the Items screens on the model

The third pull request of move 4. Nothing was run on the workstation (no local checks); hosted CI is the check.

## Built

- **The page and its filters (web-29, web-30).** `itemsPage` and `itemFacets` are `catalogModel.queried` reads of
  `ItemsPage` and `ItemFacets` on `CatalogMemberApi`, asked with the receipts they owe. The address, the waiting rows,
  the corrections of a page past the last and the too-long guards are as they were.
- **The edit (web-31).** `ItemEdit` names the item's SKU. The edit endpoint stays HTTP. Where the server runs the model,
  `ItemCommandsOverCatalog.edit` reads the item through `ItemsPage`, checks the id the page gave it, answers an edit
  that changes nothing with the item, and refuses one made on another revision with `ItemChanged` and the item as it
  is. Otherwise it sends `EditItem` on the version `ItemRows` holds, under the id `edit/<instance>/<version>`, and
  answers the item as `ItemsPage` reads it after the receipt. D1's `item` row follows the model's edit, with its audit
  line. When D1 cannot follow, that is logged and the edit stands. The screen still shows the edit at once and
  re-reads the page when it settles.
- **An import's items arriving or leaving (web-32).** After a confirm or a take-back made in this tab, the import's
  `ImportStatus` is followed until `ItemsWritten` (`writtenAt` at the confirm) or `ItemsTakenBack` (the walk recorded)
  settles it. Then the page and the facets are asked once more. Imports staged before the model are not followed.
- **The HTTP reads are gone (catalog-34).** `GET /items/page` and `/items/facets` are removed from the contract and the
  handler, and their tests read `ItemStore` or the queries.
- **The seed's trigger (host-24, Items).** The model Worker runs `seedItems` from a cron every ten minutes. The items
  it lists exclude every item of an import the model holds (one with a row in `importDraftFact`), so a seed never
  races a confirm's own create. A storage failure is logged and waits for the next run.

## Checked by

These are tests, not proofs; no rule or lock entry changed.

- `ItemSeed.test.ts`: the seed creates an item once over two runs; a store that fails ends the run without failing it.
- `ItemsArrival.test.ts`: when an import's items count as arrived or as left.
- The Items screen tests (`ItemEditor`, `ItemColumns`, `ItemsTableAddress`) answer `ItemsPage` and `ItemFacets` on
  the model client. A confirm's test checks that the status watch is opened at least once.
- The server and stack tests that read the page or the facets read `ItemStore` or the queries, and the endpoint list
  loses its two reads.

## Waits

- No in-memory test of `ItemCommandsOverCatalog.edit` itself (an edit answered at the next revision, a stale one
  refused with the item). The edit tests through the handler cover D1 alone.
- D1 follows the model's edit on the revision D1 holds. The model's revision and D1's can differ for a seeded item
  (the seed starts again at 1), and D1's line is then written on its own count.
- A take-back of an import the model does not hold (staged before it) leaves that import's seeded items in the model:
  the Items page would still list them. Not settled here.
- Only this tab's confirm or take-back is followed. Another person's import appears at the page's next read.
- A confirm that carries its own decisions (`set` in the commit's payload, which the screen no longer sends: it sends
  each act to the model first) has them saved by D1's write alone, after the model staged its plan without them. A
  Replace sent that way is written in D1 and not in the model, whose item then refuses every edit on the Items page as
  changed by someone else. The take-back tests choose Replace as the screen does; the payload's `set` is not closed.
- `ItemsWritten` is recorded when the last item's create commits. `ItemRows` writes its row after that, so the
  re-read can still miss the last rows by a moment.
