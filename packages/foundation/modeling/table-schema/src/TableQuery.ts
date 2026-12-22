/**
 * What a person asked of a table, as data: the port's filter tree, the port's sort keys and the words typed in the
 * search box. An interpreter of our own runs it over held rows (`Interpret.rules.ts`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { ObjectFilter } from "./Filter.ts"
import { PropertyOrdering } from "./Ordering.ts"
import { WithinRange } from "./RelativeRange.ts"
import { $I } from "./internal/identity.ts"

/**
 * The words typed in a table's search box, at most 200 characters.
 *
 * **Details**
 *
 * (the Items page's limit).
 *
 * @see {@link SearchText.Encoded} for the search text supplied as a string
 * @category models
 */
export const SearchText = S.String.check(S.isMaxLength(200)).pipe(
  $I.annotate("SearchText", {
    description: "The words typed in a table's search box, at most 200 characters."
  })
)

export type SearchText = typeof SearchText.Type

export declare namespace SearchText {
  /**
   * `SearchText` on the wire.
   *
   * @see {@link SearchText} for the schema that checks the search text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A table's query: the rows to keep, their order and the words of the search box.
 *
 * **Details**
 *
 * A table's query: which rows ({@link ObjectFilter}), in what order ({@link PropertyOrdering}, most significant key first) and the words of the search box ({@link SearchText}). A {@link WithinRange} restricts a column to a relative span of days. Grouping, totals and a page come with the slices that build them.
 *
 * **Example** (Start from the empty query)
 *
 * ```ts
 * import { TableQuery } from "@beep/table-schema/TableQuery"
 *
 * const query = TableQuery.empty
 * const parts = [query.orderBy.length, query.search]
 * parts // => [0, ""]
 * ```
 *
 * @see {@link TableQuery.Encoded} for fields such as `where` and `orderBy`
 * @category models
 */
export class TableQuery extends S.Opaque<TableQuery, { readonly brand: unique symbol }>()(
  S.Struct({
    where: S.OptionFromOptionalKey(ObjectFilter).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The rows to keep, as the port's filter tree; none keeps every row." })
    ),
    orderBy: S.Array(PropertyOrdering).pipe(
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "Sort keys, most significant first; none keeps the rows' own order." })
    ),
    search: SearchText.pipe(
      S.withDecodingDefaultTypeKey(Effect.succeed("")),
      S.withConstructorDefault(Effect.succeed("")),
      S.annotateKey({ description: "The words of the search box; empty searches nothing." })
    ),
    within: S.Array(WithinRange).pipe(
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({
        description:
          "Columns kept within a range of days relative to today, each ANDed with the filter; the days are worked out when the query runs."
      })
    )
  }).pipe(
    $I.annotate("TableQuery", {
      description: "A table's query: the rows to keep, their order and the words of the search box."
    })
  )
) {
  /** The query of a table nobody has asked anything of: every row, in its own order. */
  static readonly empty: TableQuery = TableQuery.make({})
}

export declare namespace TableQuery {
  /**
   * `TableQuery` on the wire.
   *
   * @see {@link TableQuery} for the schema that checks fields such as `where` and `orderBy`
   * @category models
   */
  export interface Encoded {
    readonly where?: ObjectFilter.Encoded
    readonly orderBy?: ReadonlyArray<PropertyOrdering.Encoded>
    readonly search?: string
    readonly within?: ReadonlyArray<WithinRange.Encoded>
  }
}
