/**
 * Every kind of line the grid draws, named: one of the region's entries, or the detail opened under a row. Moved
 * from `ReviewGrid.atoms.ts`; the grid's runtime makes a row's detail and every pass reads the lines through `lineMatch`.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import { dual } from "effect/Function"
import type * as Unify from "effect/Unify"

import { Entry } from "../Draft/values/Entry.value.ts"
import type { RowView } from "../Draft/values/RowView.value.ts"

export type Opened = Data.TaggedEnum<{ readonly Detail: { readonly view: RowView } }>
/**
 * Builds and tells apart a row's detail.
 *
 * **Details**
 *
 * A row's detail, drawn under it when the row is opened.
 *
 * @category constructors
 */
export const Opened = Data.taggedEnum<Opened>()
const isOpenedDetail = Opened.$is("Detail")

/**
 * A line of the table: one of the region's entries, or the detail opened under a row.
 *
 * @category models
 */
export type Line = Entry | Opened

/** What `lineMatch` does with each kind of line. */
type LineCases<R> = {
  readonly Row: (line: Extract<Entry, { readonly type: "Row" }>) => R
  readonly Group: (line: Extract<Entry, { readonly type: "Group" }>) => R
  readonly Kind: (line: Extract<Entry, { readonly type: "Kind" }>) => R
  readonly Rest: (line: Extract<Entry, { readonly type: "Rest" }>) => R
  readonly Detail: (line: Extract<Opened, { readonly _tag: "Detail" }>) => R
}

/**
 * Every kind of line the grid draws, named: a new kind cannot be drawn without each pass saying what it does with it.
 *
 * @category combinators
 */
export const lineMatch: {
  /**
   * Data-last. Reusing a renderer across group boundaries.
   *
   * **Example** (Reusing a renderer across group boundaries)
   *
   * ```ts
   * import { lineMatch } from "@inventory/review/Grid/ReviewGrid.rules"
   *
   * const labels = { Row: () => "row", Group: () => "group", Detail: () => "detail", Kind: () => "kind", Rest: ({ count }: { count: number }) => count + " ungrouped" }
   *
   * const label = lineMatch(labels)
   * label({ type: "Rest", count: 2 }) // => "2 ungrouped"
   * ```
   */
  <R>(cases: LineCases<R>): (line: Line) => R | Unify.Unify<R>
  /**
   * Data-first. Labeling the rows after the last group.
   *
   * **Example** (Labeling the rows after the last group)
   *
   * ```ts
   * import { lineMatch } from "@inventory/review/Grid/ReviewGrid.rules"
   *
   * const labels = { Row: () => "row", Group: () => "group", Detail: () => "detail", Kind: () => "kind", Rest: ({ count }: { count: number }) => count + " ungrouped" }
   *
   * lineMatch({ type: "Rest", count: 3 }, labels) // => "3 ungrouped"
   * ```
   */
  <R>(line: Line, cases: LineCases<R>): R | Unify.Unify<R>
} = dual(2, <R>(line: Line, cases: LineCases<R>): R | Unify.Unify<R> =>
  isOpenedDetail(line)
    ? Opened.$match(line, { Detail: cases.Detail })
    : Entry.match(line, { Row: cases.Row, Group: cases.Group, Kind: cases.Kind, Rest: cases.Rest })
)
