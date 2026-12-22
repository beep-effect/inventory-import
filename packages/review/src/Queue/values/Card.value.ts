/**
 * Describes the card shown in the phone review queue, including its empty starting state.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The queue card currently shown, or its empty starting state
 *
 * **Details**
 *
 * The card on screen: what names its decision, and whether it has just taken another card's place.
 *
 * @see {@link Card.Encoded} for the `key` and `moved` fields
 * @category models
 */
export class Card extends S.Opaque<Card, { readonly brand: unique symbol }>()(
  S.Struct({
    key: S.String.pipe(S.withConstructorDefault(Effect.succeed("")), S.withDecodingDefaultTypeKey(Effect.succeed(""))),
    moved: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe($I.annotate("Card", { description: "The queue card currently shown, or its empty starting state" }))
) {}
export declare namespace Card {
  /**
   * `Card` as it is encoded.
   *
   * @see {@link Card} for the schema that checks the `key` and `moved` fields
   * @category models
   */
  export interface Encoded {
    readonly key?: string
    readonly moved?: boolean
  }
}
