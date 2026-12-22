/**
 * A count the table says in words, each with its one and its many: items, a column's width, the columns let go of
 * the start, a column's place in the View list and the count line.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A count the table says.
 *
 * **Details**
 *
 * A count the table says.
 *
 * @see {@link Counted.Encoded} for the cases tagged `Items` and `Width` among others
 * @category models
 */
export const Counted = S.TaggedUnion({
  Items: { count: S.Natural },
  Width: { pixels: S.Finite },
  LetGo: { count: S.Natural, named: S.String },
  Position: { place: S.Natural, of: S.Natural },
  Rows: { count: S.Natural, one: S.String, many: S.String }
}).pipe($I.annotate("Counted", { description: "A count the table says." }))

export type Counted = typeof Counted.Type
export declare namespace Counted {
  /**
   * The encoded form accepted by the `Counted` schema.
   *
   * @see {@link Counted} for the schema that checks the cases tagged `Items` and `Width` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Items"; readonly count: number }
    | { readonly _tag: "Width"; readonly pixels: number }
    | { readonly _tag: "LetGo"; readonly count: number; readonly named: string }
    | { readonly _tag: "Position"; readonly place: number; readonly of: number }
    | { readonly _tag: "Rows"; readonly count: number; readonly one: string; readonly many: string }
}
