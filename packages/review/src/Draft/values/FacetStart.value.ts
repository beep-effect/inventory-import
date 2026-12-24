/**
 * Starts the count for a new facet group. A hash map counts literal spellings such as `__proto__` as ordinary
 * values.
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
 * @see {@link FacetStart.Encoded} for the `n` field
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
   * @see {@link FacetStart} for the schema that checks the `n` field
   * @category models
   */
  export interface Encoded {
    readonly n?: number
  }
}
