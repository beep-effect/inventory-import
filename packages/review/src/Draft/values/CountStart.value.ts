/**
 * A new review count starts at zero on construction and on decoding.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
/**
 * A count before any member
 *
 * **Details**
 *
 * A count starts at zero before its first member is counted.
 *
 * @see {@link CountStart.Encoded} for the `value` field
 * @category models
 */
export class CountStart extends S.Opaque<CountStart, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.Natural.pipe(S.withConstructorDefault(Effect.succeed(0)), S.withDecodingDefaultTypeKey(Effect.succeed(0)))
  }).pipe($I.annotate("CountStart", { description: "A count before any member" }))
) {
  static readonly is = S.is(this)
}
export declare namespace CountStart {
  /**
   * `CountStart` as it is encoded.
   *
   * @see {@link CountStart} for the schema that checks the `value` field
   * @category models
   */
  export interface Encoded {
    readonly value?: number
  }
}
