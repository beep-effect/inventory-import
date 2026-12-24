/**
 * Whether a take-back's write reversed anything, with its two makers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Confirms were taken back, or none of those named was in force any more
 *
 * **Details**
 *
 * What a take-back's write did.
 *
 * @see {@link TookBackKind.Encoded} for the input alternatives `"TookBack"` and `"NothingInForce"`
 * @category models
 */
export const TookBackKind = LiteralKit(["TookBack", "NothingInForce"]).pipe(
  $I.annotate("TookBackKind", {
    description: "Confirms were taken back, or none of those named was in force any more"
  })
)
export type TookBackKind = typeof TookBackKind.Type
export declare namespace TookBackKind {
  /**
   * The `TookBackKind` shape as it is encoded.
   *
   * @see {@link TookBackKind} for the schema that distinguishes the cases `"TookBack"` and `"NothingInForce"`
   * @category models
   */
  export type Encoded = "TookBack" | "NothingInForce"
}

class TakenBack extends S.Opaque<TakenBack, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("TookBack") }).pipe(
    $I.annotate("ConfirmTakenBack", { description: "At least one of the confirms was in force and is taken back" })
  )
) {}

class NothingInForce extends S.Opaque<NothingInForce, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NothingInForce") }).pipe(
    $I.annotate("NothingInForce", {
      description: "None of the confirms was in force any more (a second press): nothing was written"
    })
  )
) {}

/**
 * Whether a take-back's write reversed anything
 *
 * @see {@link TookBack.Encoded} for the cases tagged `TookBack` and `NothingInForce`
 * @category models
 */
export const TookBack = TookBackKind.mapMembers(() => Tuple.make(TakenBack, NothingInForce)).pipe(
  $I.annotate("TookBack", { description: "Whether a take-back's write reversed anything" }),
  S.toTaggedUnion("kind")
)
export type TookBack = typeof TookBack.Type
export declare namespace TookBack {
  /**
   * The `TookBack` shape as it is encoded.
   *
   * @see {@link TookBack} for the schema that checks the cases tagged `TookBack` and `NothingInForce`
   * @category models
   */
  export type Encoded = { readonly kind: "TookBack" } | { readonly kind: "NothingInForce" }
}
