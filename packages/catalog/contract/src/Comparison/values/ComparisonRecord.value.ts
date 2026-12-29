/**
 * One stored item as a copy of the inventory keeps it: only what Review compares, and where in the change log it
 * was read.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { OrganizationId } from "@inventory/kernel/Ids"

import { ItemFields } from "../../Item/values/ItemFields.value.ts"
import { $I } from "../../internal/identity.ts"
import { LogPosition } from "./LogPosition.value.ts"

/**
 * The form a copied item is written in. A reader refuses any other, so a later form cannot be misread as this one.
 *
 * @category constants
 */
export const comparisonFormat = 1

/**
 * One stored item as a copy of the inventory keeps it
 *
 * **Details**
 *
 * The aisle label, the import it came from, its revision and who changed it stay behind in the inventory. The item's
 * key is not repeated here: the organization and the SKU give it.
 *
 * @see {@link ComparisonRecord.Encoded} for fields such as `organizationId` and `fields`
 * @category models
 */
export class ComparisonRecord extends S.Opaque<ComparisonRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization that stores the item" })),
    position: LogPosition.pipe(S.annotateKey({ description: "The change log's position this copy was read at" })),
    format: S.Literal(comparisonFormat).pipe(S.annotateKey({ description: "The form the item is written in" })),
    fields: ItemFields.pipe(S.annotateKey({ description: "The item's fields, as Review compares them" }))
  }).pipe($I.annotate("ComparisonRecord", { description: "One stored item as a copy of the inventory keeps it" }))
) {}
export declare namespace ComparisonRecord {
  /**
   * `ComparisonRecord` on the wire.
   *
   * @see {@link ComparisonRecord} for the schema that checks fields such as `organizationId` and `fields`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly position: number
    readonly format: 1
    readonly fields: ItemFields.Encoded
  }
}
