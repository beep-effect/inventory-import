/**
 * What the server may send to the catalog's model: the commands whose input a handler works out from what D1 holds (the
 * staged file, the confirm's plan, which items changed, the stored suggestion), and nothing to read. Only the site's
 * Worker reaches it, over the service binding, never a browser. Confirm, Take back and Remove stay three `/api/v1`
 * endpoints whose handlers read D1 and then send here, and `RecordSuggestion` is here until move 5 gives it its saga.
 * `EditItem` is the one command of an item here: the endpoint that edits an item writes D1 and then sends it, until
 * the Items page reads the model's rows and the screen sends the edit itself.
 * Every kind is listed, since a kind left out is served whole (`@alchemy.run/domain/src/Api.ts:74-93`). The one thing
 * not to break: these eight are on this Api only (`MarkItemsWritten`, sent by the confirm's writing, joined them for
 * catalog-23; `MarkItemsTakenBack`, sent by the take-back's walk, for catalog-22; `EditItem` for catalog-31).
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Catalog } from "./Catalog.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the server sends to the catalog's model after reading what is stored: a file staged, an import confirmed, its items written, an import taken back and its items walked back, or removed, a suggestion recorded, and an item edited
 *
 * **Details**
 *
 * The server's Api over the catalog's model: staging, confirm, take-back, removal, a suggestion and an item's edit,
 * and no read.
 *
 * @category models
 */
export class CatalogServerApi extends Domain.Api(
  "CatalogServerApi",
  {
    model: Catalog,
    commands: [
      "StageImport",
      "ConfirmImport",
      "MarkItemsWritten",
      "TakeBackImport",
      "MarkItemsTakenBack",
      "RemoveImport",
      "RecordSuggestion",
      "EditItem"
    ],
    views: [],
    streams: [],
    queries: []
  },
  $I.named("CatalogServerApi", {
    description:
      "What the server sends to the catalog's model after reading what is stored: a file staged, an import confirmed, its items written, an import taken back and its items walked back, or removed, a suggestion recorded, and an item edited"
  })
) {}
