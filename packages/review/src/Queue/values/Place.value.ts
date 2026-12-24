/**
 * Tracks the current decision and the number of visible rows in a phone review queue.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { page } from "../ReviewQueue.data.ts"

/**
 * The current decision and visible row limit
 *
 * **Details**
 *
 * Where one queue is: the card shown, and how many rows of a plain list are drawn.
 *
 * @see {@link Place.Encoded} for the `at` and `shown` fields
 * @category models
 */
export class Place extends S.Opaque<Place, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    shown: S.Int.pipe(S.withConstructorDefault(Effect.succeed(page)))
  }).pipe($I.annotate("Place", { description: "The current decision and visible row limit" }))
) {}
export declare namespace Place {
  /**
   * `Place` as it is encoded.
   *
   * @see {@link Place} for the schema that checks the `at` and `shown` fields
   * @category models
   */
  export interface Encoded {
    readonly at: number
    readonly shown: number
  }
}
