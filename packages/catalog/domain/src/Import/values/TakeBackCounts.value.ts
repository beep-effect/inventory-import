/**
 * The items a take-back would keep, counted separately by what the confirms did to them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * What a take-back would keep
 *
 * **Details**
 *
 * Changed items of the confirms still in force.
 *
 * @see {@link TakeBackCounts.Encoded} for the `kept` and `keptReplaced` fields
 * @category models
 */
export class TakeBackCounts extends S.Opaque<TakeBackCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    kept: S.Natural.annotateKey({ description: "Items those confirms created that changed since" }),
    keptReplaced: S.Natural.annotateKey({ description: "Stored items those confirms replaced that changed since" })
  }).pipe($I.annotate("TakeBackCounts", { description: "What a take-back would keep" }))
) {}
export declare namespace TakeBackCounts {
  /**
   * The `TakeBackCounts` shape as it is encoded.
   *
   * @see {@link TakeBackCounts} for the schema that checks the `kept` and `keptReplaced` fields
   * @category models
   */
  export interface Encoded {
    readonly kept: number
    readonly keptReplaced: number
  }
}
