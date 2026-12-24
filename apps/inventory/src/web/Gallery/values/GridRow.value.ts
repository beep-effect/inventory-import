/**
 * The row shared by the grid’s columns and its editable data.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../../internal/identity.ts"

/**
 * A row of the gallery typing example
 *
 * @see {@link GridRow.Encoded} for fields such as `id` and `text`
 * @category models
 */
export class GridRow extends S.Opaque<GridRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Stable row key for the grid and stored echo" }),
    text: S.String.annotateKey({ description: "Short text editor" }),
    number: S.NullOr(S.Finite).annotateKey({ description: "Number editor, including a cleared cell" }),
    url: S.String.annotateKey({ description: "URL editor" }),
    long: S.String.annotateKey({ description: "Long text editor" }),
    textShown: S.String.annotateKey({ description: "Short text with a display cell" }),
    numberShown: S.NullOr(S.Finite).annotateKey({ description: "Number with a display cell" }),
    urlShown: S.String.annotateKey({ description: "URL with a display cell" }),
    longShown: S.String.annotateKey({ description: "Long text with a display cell" })
  }).pipe($I.annotate("GridRow", { description: "A row of the gallery typing example" }))
) {}

export declare namespace GridRow {
  /**
   * The grid row’s editable values, keyed by column.
   *
   * @see {@link GridRow} for the schema that checks fields such as `id` and `text`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly text: string
    readonly number: number | null
    readonly url: string
    readonly long: string
    readonly textShown: string
    readonly numberShown: number | null
    readonly urlShown: string
    readonly longShown: string
  }
}
