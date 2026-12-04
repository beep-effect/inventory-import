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
 * Which filters an undo puts back, read from the stored patch (`Patch.value.ts`).
 *
 * @category models
 */
export const FilterRestore = S.TaggedUnion({
  None: {},
  Column: { column: S.String, filters: S.Array(ViewFilter) },
  All: { filters: S.Array(ViewFilter) }
}).pipe($I.annotate("FilterRestore", { description: "Which filters an undo operation restores" }))
/** The decoded value of `FilterRestore`. */
export type FilterRestore = typeof FilterRestore.Type
export declare namespace FilterRestore {
  export namespace None {
    export interface Encoded {
      readonly _tag: "None"
    }
  }
  export namespace Column {
    export interface Encoded {
      readonly _tag: "Column"
      readonly column: string
      readonly filters: ReadonlyArray<ViewFilter.Encoded>
    }
  }
  export namespace All {
    export interface Encoded {
      readonly _tag: "All"
      readonly filters: ReadonlyArray<ViewFilter.Encoded>
    }
  }
  export type Encoded = None.Encoded | Column.Encoded | All.Encoded
}
