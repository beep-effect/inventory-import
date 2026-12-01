/**
 * One newly met facet spelling group, before rows have been counted or spellings recorded: each new group starts
 * with its own empty spelling record. Its identity is the one it had in `internal/CountStart.schema.ts`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("internal/CountStart")

/** One newly encountered facet spelling group, before rows have been counted or spellings recorded. */
export class FacetStart extends S.Opaque<FacetStart, { readonly brand: unique symbol }>()(
  S.Struct({
    n: S.Natural.pipe(S.withConstructorDefault(Effect.succeed(0)), S.withDecodingDefaultTypeKey(Effect.succeed(0))),
    spellings: S.Record(S.String, S.Finite.pipe(S.mutableKey)).pipe(
      S.withConstructorDefault(Effect.sync(() => ({}))),
      S.withDecodingDefaultTypeKey(Effect.sync(() => ({})))
    )
  }).pipe($I.annoteSchema("FacetStart", { description: "A new facet group's count and spellings" }))
) {}
/** `FacetStart` as it is encoded. */
export declare namespace FacetStart {
  export interface Encoded {
    readonly n?: number
    readonly spellings?: Record<string, number>
  }
}
