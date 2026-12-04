/**
 * The items a take-back would keep, counted separately by what the confirms did to them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Changed items of the confirms still in force.
 *
 * @category models
 */
export class TakeBackCounts extends S.Opaque<TakeBackCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    kept: S.Natural.annotateKey({ description: "Items those confirms created that changed since" }),
    keptReplaced: S.Natural.annotateKey({ description: "Stored items those confirms replaced that changed since" })
  }).pipe($I.annotate("TakeBackCounts", { description: "What a take-back would keep" }))
) {}
export declare namespace TakeBackCounts {
  export interface Encoded {
    readonly kept: number
    readonly keptReplaced: number
  }
}
