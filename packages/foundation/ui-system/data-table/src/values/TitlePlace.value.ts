/**
 * Where the table's title column is among the drawn columns.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Where the table's title column is among the drawn columns.
 *
 * **Details**
 *
 * The place among the drawn columns where the title property is drawn (`Drawn`), or none of them draws it
 * (`Undrawn`): then the first column stands for it, as before the title column could be moved.
 *
 * @see {@link TitlePlace.Encoded} for the input alternatives `Drawn.Encoded` and `Undrawn.Encoded`
 * @category models
 */
export const TitlePlace = S.TaggedUnion({
  Drawn: {
    at: S.Int.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
      description: "The place among the drawn columns, 0 first."
    })
  },
  Undrawn: {}
}).pipe($I.annotate("TitlePlace", { description: "Where the table's title column is among the drawn columns." }))

export type TitlePlace = typeof TitlePlace.Type

export declare namespace TitlePlace {
  /**
   * The title property is drawn at this place.
   *
   * @category models
   */
  export type Drawn = Extract<TitlePlace, { readonly _tag: "Drawn" }>
  /**
   * Encoded forms of {@link Drawn}.
   *
   * @category models
   */
  export namespace Drawn {
    /**
     * Encoded form of {@link Drawn}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Drawn"
      readonly at: number
    }
  }
  /**
   * No drawn column shows the title property.
   *
   * @category models
   */
  export type Undrawn = Extract<TitlePlace, { readonly _tag: "Undrawn" }>
  /**
   * Encoded forms of {@link Undrawn}.
   *
   * @category models
   */
  export namespace Undrawn {
    /**
     * Encoded form of {@link Undrawn}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Undrawn"
    }
  }
  /**
   * Encoded form of {@link TitlePlace}.
   *
   * @see {@link TitlePlace} for the schema that distinguishes the cases `Drawn.Encoded` and `Undrawn.Encoded`
   * @category models
   */
  export type Encoded = Drawn.Encoded | Undrawn.Encoded
}
