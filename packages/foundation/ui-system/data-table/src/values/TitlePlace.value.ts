/**
 * Where the table's title column is among the drawn columns.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The place among the drawn columns where the title property is drawn (`Drawn`), or none of them draws it (`Undrawn`): then the first column stands for it, as before the title column could be moved.
 *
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

/**
 * Runtime type of {@link TitlePlace}.
 *
 * @category models
 */
export type TitlePlace = typeof TitlePlace.Type

/**
 * Companion namespace for {@link TitlePlace}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace TitlePlace {
  /**
   * The title property is drawn at this place.
   *
   * @category type-level
   */
  export type Drawn = Extract<TitlePlace, { readonly _tag: "Drawn" }>
  /**
   * Encoded forms of {@link Drawn}.
   *
   * @category type-level
   */
  export namespace Drawn {
    /**
     * Encoded form of {@link Drawn}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Drawn"
      readonly at: number
    }
  }
  /**
   * No drawn column shows the title property.
   *
   * @category type-level
   */
  export type Undrawn = Extract<TitlePlace, { readonly _tag: "Undrawn" }>
  /**
   * Encoded forms of {@link Undrawn}.
   *
   * @category type-level
   */
  export namespace Undrawn {
    /**
     * Encoded form of {@link Undrawn}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Undrawn"
    }
  }
  /**
   * Encoded form of {@link TitlePlace}.
   *
   * @category type-level
   */
  export type Encoded = Drawn.Encoded | Undrawn.Encoded
}
