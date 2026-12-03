/**
 * One newly met facet spelling group, before rows have been counted. Its spellings are tallied in a hash map of its
 * own (`Region/ReviewRegion.runtime.ts`), never a plain record a spelling `__proto__` would miss. Its identity is the one it had in `internal/CountStart.schema.ts`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("internal/CountStart")

/** One newly encountered facet spelling group, before rows have been counted. */
export class FacetStart extends S.Opaque<FacetStart, { readonly brand: unique symbol }>()(
  S.Struct({
    n: S.Natural.pipe(S.withConstructorDefault(Effect.succeed(0)), S.withDecodingDefaultTypeKey(Effect.succeed(0)))
  }).pipe($I.annoteSchema("FacetStart", { description: "A new facet group's count" }))
) {}
/** `FacetStart` as it is encoded. */
export declare namespace FacetStart {
  export interface Encoded {
    readonly n?: number
  }
}
