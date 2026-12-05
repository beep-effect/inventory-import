/**
 * The card a phone queue shows. Its identity is the one it had in `internal/ReviewQueue.tsx`,
 * `@beep/inventory/review/ReviewQueue/Card`.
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
   * @category models
   */
  export interface Encoded {
    readonly key?: string
    readonly moved?: boolean
  }
}
