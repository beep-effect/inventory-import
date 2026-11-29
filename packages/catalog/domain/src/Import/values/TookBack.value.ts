/**
 * Whether a take-back's write reversed anything, with its two makers.
 *
 * @packageDocumentation
 */
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as Tuple from "effect/Tuple"
import * as S from "effect/Schema"

/** What a take-back's write did. */
export const TookBackKind = LiteralKit(["tookBack", "nothingInForce"]).annotate({
  identifier: "TookBackKind",
  description: "Confirms were taken back, or none of those named was in force any more"
})
/** The decoded value of `TookBackKind`. */
export type TookBackKind = typeof TookBackKind.Type
/** `TookBackKind` as it is encoded. */
export declare namespace TookBackKind {
  export type Encoded = "tookBack" | "nothingInForce"
}

class TakenBack extends S.Opaque<TakenBack, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("tookBack") }).annotate({
    identifier: "TakenBack",
    description: "At least one of the confirms was in force and is taken back"
  })
) {}

class NothingInForce extends S.Opaque<NothingInForce, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("nothingInForce") }).annotate({
    identifier: "NothingInForce",
    description: "None of the confirms was in force any more (a second press): nothing was written"
  })
) {}

/** Whether a take-back's write reversed anything. */
export const TookBack = TookBackKind.mapMembers(() => Tuple.make(TakenBack, NothingInForce)).pipe(
  S.annotate({ identifier: "TookBack", description: "Whether a take-back's write reversed anything" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `TookBack`. */
export type TookBack = typeof TookBack.Type
/** `TookBack` as it is encoded. */
export declare namespace TookBack {
  export type Encoded = { readonly kind: "tookBack" } | { readonly kind: "nothingInForce" }
}
/** At least one confirm was taken back. */
export const tookBack: TookBack = TakenBack.make({})
/** None of the confirms was in force any more. */
export const nothingInForce: TookBack = NothingInForce.make({})
