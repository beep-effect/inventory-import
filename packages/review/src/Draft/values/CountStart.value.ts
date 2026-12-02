/**
 * The starting value of one of the review's counts: construction and decoding both start at zero. Its identity is
 * the one it had in `internal/CountStart.schema.ts`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
const $I = $ReviewId.create("internal/CountStart")

/** A count starts at zero before its first member is counted. */
export class CountStart extends S.Opaque<CountStart, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.Natural.pipe(S.withConstructorDefault(Effect.succeed(0)), S.withDecodingDefaultTypeKey(Effect.succeed(0)))
  }).pipe($I.annoteSchema("CountStart", { description: "A count before any member" }))
) {}
/** `CountStart` as it is encoded. */
export declare namespace CountStart {
  export interface Encoded {
    readonly value?: number
  }
}
