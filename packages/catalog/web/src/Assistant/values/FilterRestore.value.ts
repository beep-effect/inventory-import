/**
 * Which filters taking one change back puts back: none, one column's, or every column's.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ViewFilter } from "./ViewFilter.value.ts"

/**
 * Which filters an undo operation restores
 *
 * **Details**
 *
 * An undo can restore all filters, one column's filters or none, depending on the saved change.
 *
 * @see {@link FilterRestore.Encoded} for the input alternatives including `None.Encoded` and `Column.Encoded`
 * @category models
 */
export const FilterRestore = S.TaggedUnion({
  None: {},
  Column: { column: S.String, filters: S.Array(ViewFilter) },
  All: { filters: S.Array(ViewFilter) }
}).pipe($I.annotate("FilterRestore", { description: "Which filters an undo operation restores" }))
export type FilterRestore = typeof FilterRestore.Type
export declare namespace FilterRestore {
  /**
   * The encoded form of the None filter restoration case.
   *
   * @category models
   */
  export namespace None {
    /**
     * The `None` case of `FilterRestore` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "None"
    }
  }
  /**
   * The encoded form of the Column filter restoration case.
   *
   * @category models
   */
  export namespace Column {
    /**
     * The `Column` case of `FilterRestore` in its serialized form, with `column`, `filters`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Column"
      readonly column: string
      readonly filters: ReadonlyArray<ViewFilter.Encoded>
    }
  }
  /**
   * The encoded form of the All filter restoration case.
   *
   * @category models
   */
  export namespace All {
    /**
     * The `All` case of `FilterRestore` in its serialized form, with `filters`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "All"
      readonly filters: ReadonlyArray<ViewFilter.Encoded>
    }
  }
  /**
   * The encoded form accepted by the `FilterRestore` schema.
   *
   * @see {@link FilterRestore} for the schema that distinguishes the cases including `None.Encoded` and `Column.Encoded`
   * @category models
   */
  export type Encoded = None.Encoded | Column.Encoded | All.Encoded
}
