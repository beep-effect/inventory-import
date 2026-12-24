/**
 * What one import's confirms wrote that is still theirs to take back: the items they created that are still stored,
 * and the copies their replaces put aside that no take-back has put back. The saga that walks a take-back's items
 * (`TakeBackItems`) reads it first. The one thing not to break: it is read from what `ItemRows` stored of the items'
 * own events, so an item a confirm planned and did not write (already there, changed since) is not in it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ItemRow } from "./ItemRow.value.ts"
import { ReplacedCopy } from "./ReplacedCopy.value.ts"

/**
 * What one import's confirms wrote that a take-back can still reach
 *
 * **Details**
 *
 * `created` holds the row of every stored item one of the import's confirms created, whoever changed it since.
 * `replaced` holds every copy one of the import's replaces put aside and no take-back put back, in the order the
 * replaces were written.
 *
 * @see {@link HeldByImport.Encoded} for the `created` and `replaced` fields
 * @category models
 */
export class HeldByImport extends S.Opaque<HeldByImport, { readonly brand: unique symbol }>()(
  S.Struct({
    created: S.Array(ItemRow).annotateKey({ description: "The stored items the import's confirms created" }),
    replaced: S.Array(ReplacedCopy).annotateKey({
      description: "The copies the import's replaces put aside and no take-back put back, oldest first"
    })
  }).pipe(
    $I.annotate("HeldByImport", { description: "What one import's confirms wrote that a take-back can still reach" })
  )
) {}
export declare namespace HeldByImport {
  /**
   * The `HeldByImport` shape as it is encoded.
   *
   * @see {@link HeldByImport} for the schema that checks the `created` and `replaced` fields
   * @category models
   */
  export interface Encoded {
    readonly created: ReadonlyArray<ItemRow.Encoded>
    readonly replaced: ReadonlyArray<ReplacedCopy.Encoded>
  }
}
