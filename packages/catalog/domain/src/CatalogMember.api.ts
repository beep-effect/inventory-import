/**
 * What a member's browser may send to the catalog's model: the acts of the Review and Match steps, each on one import, and a manual item edit,
 * and what it may read: one import's status and place (`ImportStatus`), the
 * organization's count of finished imports and take-backs (`ItemsSettled`), which its open Items pages follow, an import's recorded acts (`ImportActs`), the history of its
 * confirms and take-backs (`ImportHistory`), the review
 * its Review step opens on (`ImportReview`, and `ImportReviewItems` for the stored items it had no room for), its steps (`MySteps`, `MyStepUnder`), and its Result step's numbers and
 * rows (`ImportResultCounts`, `ImportOutcomes`) and what a take-back would do now (`TakeBackPreview`), which the Result
 * step does not read yet, and the Items page's table, its filters' values and every item by SKU (`ItemsPage`,
 * `ItemFacets`, `ItemsBySku`), and the organization's confirmed imports and the values its imports wrote (`PastImports`,
 * `ImportChanges`), which the first screen and the Activity page read. `RecordSuggestion` is the press of Suggest
 * fixes: it names the import and nothing else, and the pass it starts is the model's own. Confirm, Take back and
 * Remove are not here:
 * each stays an `/api/v1` endpoint of the site whose handler reads D1 first and then sends the command through
 * `CatalogServerApi`. Every kind is listed, since a kind left out is served whole
 * (`@alchemy.run/domain/src/Api.ts:74-93`). The one thing not to break: no command whose input the server works out
 * from what is stored (a staging, a confirm, a take-back, a removal) is on this Api, nor the command that ends a
 * suggestion pass, so a crafted request from a browser never sends one.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Catalog } from "./Catalog.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What a member may send to the catalog's model, and read of it: a column's match, the withdrawal of a choice, a decision on a row or a group of rows, its undo, the reopening of a closed import, a request for suggestions, an item edit and one import's status
 *
 * **Details**
 *
 * A member's Api over the catalog's model: the review's acts, a column's match, the withdrawal of a choice, a reopening, an item edit and an import's status.
 *
 * @category models
 */
export class CatalogMemberApi extends Domain.Api(
  "CatalogMemberApi",
  {
    model: Catalog,
    commands: [
      "MatchColumn",
      "WithdrawAct",
      "ReopenImport",
      "DecideRow",
      "UndoRowStep",
      "DecideGroup",
      "UndoGroup",
      "RecordSuggestion",
      "EditItem"
    ],
    views: ["ImportStatus", "ItemsSettled"],
    streams: ["ImportActs", "ImportHistory"],
    queries: [
      "ImportReview",
      "ImportReviewItems",
      "MySteps",
      "MyStepUnder",
      "ImportResultCounts",
      "ImportOutcomes",
      "TakeBackPreview",
      "ItemsPage",
      "ItemFacets",
      "ItemsBySku",
      "PastImports",
      "ImportChanges"
    ]
  },
  $I.named("CatalogMemberApi", {
    description:
      "What a member may send to the catalog's model, and read of it: a column's match, the withdrawal of a choice, a decision on a row or a group of rows, its undo, the reopening of a closed import, a request for suggestions, an item edit and one import's status"
  })
) {}
