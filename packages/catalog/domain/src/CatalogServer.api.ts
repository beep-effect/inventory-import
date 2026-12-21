/**
 * What the server may send to the catalog's model: the commands whose input a handler works out from what D1 holds (the
 * staged file, the confirm's plan, which items changed), and nothing to read. Only the site's Worker reaches it, over
 * the service binding, never a browser. Confirm, Take back and Remove stay three `/api/v1` endpoints whose handlers
 * read D1 and then send here.
 * A take-back of an import staged before the model sends RemoveItem for the seeded rows D1 no longer holds.
 * Only members send EditItem. Every kind is listed because an omitted kind is served whole.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Catalog } from "./Catalog.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the server sends to the catalog's model after reading what is stored: an upload begun or cancelled, a file staged, an import confirmed, its items written, an import taken back and its items walked back, or removed, and an item removed
 *
 * **Details**
 *
 * The server's Api over the catalog's model: an upload's begin and cancel, staging, confirm, take-back, removal, and an
 * item's removal, and no read.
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
      "RemoveItem"
    ],
    views: [],
    streams: [],
    queries: []
  },
  $I.named("CatalogServerApi", {
    description:
      "What the server sends to the catalog's model after reading what is stored: an upload begun or cancelled, a file staged, an import confirmed, its items written, an import taken back and its items walked back, or removed, and an item removed"
  })
) {}
