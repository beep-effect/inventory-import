/**
 * Whether a take-back's write reversed anything, with its two makers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/** What a take-back's write did. */
export const TookBackKind = LiteralKit(["tookBack", "nothingInForce"]).pipe($I.annotate("TookBackKind", {
  description: "Confirms were taken back, or none of those named was in force any more"
}))
/** The decoded value of `TookBackKind`. */
export type TookBackKind = typeof TookBackKind.Type
/** `TookBackKind` on the wire. */
export declare namespace TookBackKind {
  export type Encoded = "tookBack" | "nothingInForce"
}

class TakenBack extends S.Opaque<TakenBack, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("tookBack") }).pipe($I.annotate("TakenBack", {
    description: "At least one of the confirms was in force and is taken back"
  }))
) {}

class NothingInForce extends S.Opaque<NothingInForce, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("nothingInForce") }).pipe($I.annotate("NothingInForce", {
    description: "None of the confirms was in force any more (a second press): nothing was written"
  }))
) {}

/** Whether a take-back's write reversed anything. */
export const TookBack = TookBackKind.mapMembers(() => Tuple.make(TakenBack, NothingInForce)).pipe(
  $I.annotate("TookBack", { description: "Whether a take-back's write reversed anything" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `TookBack`. */
export type TookBack = typeof TookBack.Type
/** `TookBack` on the wire. */
export declare namespace TookBack {
  export type Encoded = { readonly kind: "tookBack" } | { readonly kind: "nothingInForce" }
}
