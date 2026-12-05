/**
 * The filter menu's rows, as data: each is a condition the query holds, or one the person is still writing. Only the
 * first kind is ever in the query; the second is shown in the menu and never written until its value is complete.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConditionOperator, Join } from "@beep/table-schema/Condition"
import { ObjectFilter } from "@beep/table-schema/Filter"
import { PropertyApiName } from "@beep/table-schema/Identifier"

import { $I } from "../internal/identity.ts"

/**
 * The key one row of the filter menu is told apart by while it is dragged or edited, made as today's `generateId`
 * makes a filter's id.
 *
 * @category models
 */
export const RowKey = S.NonEmptyString.pipe(
  $I.annotate("RowKey", { description: "The key one row of the filter menu is told apart by." })
)

/**
 * Runtime type of {@link RowKey}.
 *
 * @category models
 */
export type RowKey = typeof RowKey.Type

/**
 * Companion namespace for {@link RowKey}.
 *
 * @category type-level
 */
export declare namespace RowKey {
  /**
   * Encoded form of {@link RowKey}.
   *
   * @category type-level
   */
  export type Encoded = string
}

const key = RowKey.annotateKey({ description: "The row's key." })

/**
 * One row of the filter menu: `Applied`, a condition of the query (the port's filter, read back for its field,
 * comparison and value), or `Pending`, a field and a comparison whose value is not complete yet ("Name contains"
 * with nothing typed), which the query does not hold.
 *
 * @category models
 */
export const FilterMenuRow = S.TaggedUnion({
  Applied: {
    key,
    filter: ObjectFilter.annotateKey({ description: "The condition, as the query holds it." })
  },
  Pending: {
    key,
    property: PropertyApiName.annotateKey({ description: "The field the row filters." }),
    operator: ConditionOperator.annotateKey({ description: "The comparison chosen." }),
    texts: S.Array(S.String).annotateKey({ description: "What was typed or picked so far, as text." })
  }
}).pipe(
  $I.annotate("FilterMenuRow", {
    description: "One row of the filter menu: a condition of the query, or one still being written."
  })
)

/**
 * Runtime type of {@link FilterMenuRow}.
 *
 * @category models
 */
export type FilterMenuRow = typeof FilterMenuRow.Type

/**
 * Companion namespace for {@link FilterMenuRow}.
 *
 * @category type-level
 */
export declare namespace FilterMenuRow {
  /**
   * A condition of the query.
   *
   * @category type-level
   */
  export type Applied = Extract<FilterMenuRow, { readonly _tag: "Applied" }>
  /**
   * A row still being written.
   *
   * @category type-level
   */
  export type Pending = Extract<FilterMenuRow, { readonly _tag: "Pending" }>
  /**
   * Encoded form of {@link FilterMenuRow}.
   *
   * @category type-level
   */
  export type Encoded =
    | { readonly _tag: "Applied"; readonly key: RowKey.Encoded; readonly filter: ObjectFilter.Encoded }
    | {
        readonly _tag: "Pending"
        readonly key: RowKey.Encoded
        readonly property: PropertyApiName.Encoded
        readonly operator: ConditionOperator.Encoded
        readonly texts: ReadonlyArray<string>
      }
}

/**
 * What one row of the menu reads as: its field, its comparison and its value as text (none, one, the two ends, or the
 * values picked). The fields of a `Pending` row, less its key.
 *
 * @category models
 */
export type RowDraft = Omit<FilterMenuRow.Pending, "_tag" | "key">

/**
 * What the filter menu shows and writes: its rows, the join between them and how many rows it has made (the next
 * row's key).
 *
 * @category models
 */
export class FilterMenuState extends S.Opaque<FilterMenuState, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.Array(FilterMenuRow).annotateKey({ description: "The menu's rows, complete or still being written." }),
    join: Join.annotateKey({ description: "How the rows are joined: all of them, or any." }),
    made: S.Int.annotateKey({ description: "How many rows the menu has made: the next row's key." })
  }).pipe($I.annotate("FilterMenuState", { description: "What the filter menu shows and writes." }))
) {}

/**
 * Companion namespace for {@link FilterMenuState}.
 *
 * @category type-level
 */
export declare namespace FilterMenuState {
  /**
   * Encoded form of {@link FilterMenuState}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly rows: ReadonlyArray<FilterMenuRow.Encoded>
    readonly join: Join.Encoded
    readonly made: number
  }
}
