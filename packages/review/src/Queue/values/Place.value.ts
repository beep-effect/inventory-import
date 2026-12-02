/**
 * Where one phone queue is. Its identity is the one it had in `internal/ReviewQueue.tsx`,
 * `@beep/inventory/review/ReviewQueue/Place`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
import { page } from "../ReviewQueue.data.ts"

/** Where one queue is: the card shown, and how many rows of a plain list are drawn. */
export class Place extends S.Opaque<Place, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    shown: S.Int.pipe(S.withConstructorDefault(Effect.succeed(page)))
  }).pipe(
    $ReviewId.create("ReviewQueue").annoteSchema("Place", { description: "The current decision and visible row limit" })
  )
) {}
/** `Place` as it is encoded. */
export declare namespace Place {
  export interface Encoded {
    readonly at: number
    readonly shown: number
  }
}
