/**
 * What the server may send to the catalog's model: the commands whose input a handler works out from what D1 holds (the
 * staged file, the confirm's plan, which items changed, the stored suggestion), and nothing to read. Only the site's
 * Worker reaches it, over the service binding, never a browser. Confirm, Take back and Remove stay three `/api/v1`
 * endpoints whose handlers read D1 and then send here, and `RecordSuggestion` is here until move 5 gives it its saga.
 * `EditItem` and `RemoveItem` are the two commands of an item here: the endpoint that edits an item sends the edit,
 * and a take-back of an import staged before the model, written to D1, sends a removal for each item the seed copied of
 * it that D1 no longer holds. Every kind is listed, since a kind left out is served whole
 * (`@alchemy.run/domain/src/Api.ts:74-93`). The one thing not to break: these eleven are on this Api only
 * (`MarkItemsWritten`, sent by the confirm's writing, joined them for catalog-23; `MarkItemsTakenBack`, sent by the
 * take-back's walk, for catalog-22; `EditItem` for catalog-31; `RemoveItem` for the seeded items' take-back;
 * `BeginUpload` and `DiscardUpload`, sent by the upload's endpoints before they write or delete its pieces, for
 * host-26). `ExpireUpload` is on no served Api: only the upload's own deadline sends it.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Catalog } from "./Catalog.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the server sends to the catalog's model after reading what is stored: an upload begun or cancelled, a file staged, an import confirmed, its items written, an import taken back and its items walked back, or removed, a suggestion recorded, and an item edited or removed
 *
 * **Details**
 *
 * The server's Api over the catalog's model: an upload's begin and cancel, staging, confirm, take-back, removal, a
 * suggestion, and an item's edit or removal, and no read.
 *
 * @category models
 */
export class CatalogServerApi extends Domain.Api(
  "CatalogServerApi",
  {
    model: Catalog,
    commands: [
      "BeginUpload",
      "DiscardUpload",
      "StageImport",
      "ConfirmImport",
      "MarkItemsWritten",
      "TakeBackImport",
      "MarkItemsTakenBack",
      "RemoveImport",
      "RecordSuggestion",
      "EditItem",
      "RemoveItem"
    ],
    views: [],
    streams: [],
    queries: []
  },
  $I.named("CatalogServerApi", {
    description:
      "What the server sends to the catalog's model after reading what is stored: an upload begun or cancelled, a file staged, an import confirmed, its items written, an import taken back and its items walked back, or removed, a suggestion recorded, and an item edited or removed"
  })
) {}
