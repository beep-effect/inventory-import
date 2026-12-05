/**
 * One newly met facet spelling group, before rows have been counted. Its spellings are tallied in a hash map of its
 * own (`Region/ReviewRegion.runtime.ts`), never a plain record a spelling `__proto__` would miss. Its identity is the one it had in `internal/CountStart.schema.ts`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A new facet group's count
 *
 * **Details**
 *
 * One newly encountered facet spelling group, before rows have been counted.
 *
 * @category models
 */
export class FacetStart extends S.Opaque<FacetStart, { readonly brand: unique symbol }>()(
  S.Struct({
    n: S.Natural.pipe(S.withConstructorDefault(Effect.succeed(0)), S.withDecodingDefaultTypeKey(Effect.succeed(0)))
  }).pipe($I.annotate("FacetStart", { description: "A new facet group's count" }))
) {
  static readonly is = S.is(this)
}
export declare namespace FacetStart {
  /**
   * `FacetStart` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly n?: number
  }
}
