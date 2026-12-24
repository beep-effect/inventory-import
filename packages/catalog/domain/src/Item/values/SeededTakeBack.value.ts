/**
 * What a take-back of an import the catalog's model has no record of does to the items the seed copied into the model:
 * what one item's removal answered, and the totals the take-back logs. The one thing not to break: an item the stored
 * records still hold (a changed record the take-back kept) is counted as still stored and never removed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What one seeded item's removal answered: removed, kept as the model holds it, or refused
 *
 * **Details**
 *
 * `Kept` is the model's own answer for an item changed since the version the removal named. `Refused` is any
 * other answer: a rejection, or a send that did not reach the model. Both leave the item in the model.
 *
 * @see {@link SeededRemoval.Encoded} for the input alternatives including `"Removed"` and `"Kept"`
 * @category models
 */
export const SeededRemoval = LiteralKit(["Removed", "Kept", "Refused"]).pipe(
  $I.annotate("SeededRemoval", {
    description: "What one seeded item's removal answered: removed, kept as the model holds it, or refused"
  })
)
export type SeededRemoval = typeof SeededRemoval.Type
export declare namespace SeededRemoval {
  /**
   * The `SeededRemoval` shape as it is encoded.
   *
   * @see {@link SeededRemoval} for the schema that distinguishes the cases including `"Removed"` and `"Kept"`
   * @category models
   */
  export type Encoded = "Removed" | "Kept" | "Refused"
}

/**
 * What a take-back did to the import's seeded items
 *
 * **Details**
 *
 * How many of the import's items the model held it removed, how many the model kept (changed since) or refused, and
 * how many it left because the stored records still hold them.
 *
 * @see {@link SeededTakeBack.Encoded} for fields such as `removed` and `kept`
 * @see {@link SeededRemoval} for the per-item results counted here
 * @category models
 */
export class SeededTakeBack extends S.Opaque<SeededTakeBack, { readonly brand: unique symbol }>()(
  S.Struct({
    removed: S.Natural.annotateKey({ description: "Seeded items the model removed" }),
    kept: S.Natural.annotateKey({ description: "Seeded items the model kept, changed since the version named" }),
    refused: S.Natural.annotateKey({
      description: "Seeded items whose removal was refused or did not reach the model"
    }),
    stillStored: S.Natural.annotateKey({ description: "Seeded items the stored records still hold, left as they are" })
  }).pipe(
    $I.annotate("SeededTakeBack", {
      description: "What a take-back did to the import's seeded items"
    })
  )
) {}
export declare namespace SeededTakeBack {
  /**
   * The `SeededTakeBack` shape as it is encoded.
   *
   * @see {@link SeededTakeBack} for the schema that checks fields such as `removed` and `kept`
   * @category models
   */
  export interface Encoded {
    readonly removed: number
    readonly kept: number
    readonly refused: number
    readonly stillStored: number
  }
}

/**
 * What a take-back that touched none of the import's seeded items did: nothing, counted
 *
 * **Example** (Answer a take-back that found nothing in the model)
 *
 * ```ts
 * import { nothingTakenBack } from "@inventory/catalog-domain/Item/values/SeededTakeBack.value"
 *
 * nothingTakenBack.removed // => 0
 * ```
 *
 * @category constants
 */
export const nothingTakenBack: SeededTakeBack = SeededTakeBack.make({ removed: 0, kept: 0, refused: 0, stillStored: 0 })
