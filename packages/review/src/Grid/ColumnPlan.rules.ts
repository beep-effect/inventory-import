/**
 * How the review table shares its width out, as a pure rule so it can be tested without a browser. The one thing a
 * reader must not break: a `Fit` column is never cut. When the room cannot hold every column, the `Fit` column with
 * the lowest priority moves into the row's detail first, then, once no `Fit` column is left to move, a `Fill` column
 * other than the first (a second description, a note); only when the columns that must stay still do not fit does the
 * table scroll sideways, with its first column pinned. `Fill` columns share what is left and end in an ellipsis.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Ordering from "effect/Ordering"
import * as S from "effect/Schema"

import { ColumnSize } from "../Region/values/ColumnSize.value.ts"
import { $I } from "../internal/identity.ts"

/** One column as the rule sees it, in table order. */
class SizedColumn extends S.Opaque<SizedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    size: ColumnSize,
    need: S.Finite.pipe(
      S.annotateKey({ description: "Width of the longest value and header, or the minimum for a fill column" })
    ),
    priority: S.Finite.pipe(S.annotateKey({ description: "Columns with higher priority stay longer" })),
    keep: S.Boolean.pipe(S.annotateKey({ description: "Whether the column must stay in the table" }))
  }).pipe($I.annotate("SizedColumn", { description: "A measured column before table widths are assigned" }))
) {}
/**
 * A column's measurements before planning.
 *
 * @category models
 */
export type SizedColumnInput = Parameters<typeof SizedColumn.make>[0]

/** Widths and visibility for the columns in one table. */
class ColumnPlan extends S.Opaque<ColumnPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    shown: S.Array(S.Struct({ id: S.String, width: S.Finite })),
    flex: S.Option(S.String).pipe(S.annotateKey({ description: "Column taking the room left by the others" })),
    folded: S.Array(S.String).pipe(S.annotateKey({ description: "Columns moved to the row detail, in table order" })),
    minWidth: S.Finite,
    scrolls: S.Boolean
  }).pipe($I.annotate("ColumnPlan", { description: "Columns left in the table or moved to row detail" }))
) {
  static readonly equivalence = S.toEquivalence(this)
}

/**
 * Structural equality for published table plans.
 *
 * @category predicates
 */
export const sameColumnPlan: {
  /**
   * Data-last. Comparing a new layout with the saved one.
   *
   * **Example** (Comparing a new layout with the saved one)
   *
   * ```ts
   * import { planColumns, sameColumnPlan } from "@inventory/review/Grid/ColumnPlan.rules"
   *
   * const layout = () => planColumns({ columns: [], room: 300, fixed: 20 })
   *
   * const matches = sameColumnPlan(layout())
   * matches(layout()) // => true
   * ```
   */
  (that: ColumnPlan): (self: ColumnPlan) => boolean
  /**
   * Data-first. Recognizing equivalent layouts computed independently.
   *
   * **Example** (Recognizing equivalent layouts computed independently)
   *
   * ```ts
   * import { planColumns, sameColumnPlan } from "@inventory/review/Grid/ColumnPlan.rules"
   *
   * const layout = () => planColumns({ columns: [], room: 300, fixed: 20 })
   *
   * sameColumnPlan(layout(), layout()) // => true
   * ```
   */
  (self: ColumnPlan, that: ColumnPlan): boolean
} = dual(2, ColumnPlan.equivalence)

/**
 * Widths for the columns the person is showing, given the room the table has and what it takes beside them
 * (`fixed`: the status and actions columns).
 *
 * **Example** (Folding the lowest-priority column first)
 *
 * ```ts
 * import { planColumns } from "@inventory/review/Grid/ColumnPlan.rules"
 *
 * planColumns({
 *   columns: [
 *     { id: "name", size: "Fill", need: 200, priority: 9, keep: true },
 *     { id: "sku", size: "Fit", need: 120, priority: 1, keep: false },
 *     { id: "note", size: "Fit", need: 300, priority: 0, keep: false }
 *   ],
 *   fixed: 240,
 *   room: 700
 * }).folded
 * // => ["note"]
 * ```
 *
 * @category constructors
 */
export function planColumns(input: {
  readonly columns: ReadonlyArray<SizedColumnInput>
  readonly fixed: number
  readonly room: number
}): ColumnPlan {
  const { fixed, room } = input
  const columns = A.map(input.columns, (column) => SizedColumn.make(column))
  const total = (folded: HashSet.HashSet<string>): number =>
    A.reduce(columns, fixed, (sum, column) => (HashSet.has(folded, column.id) ? sum : sum + column.need))

  // The lowest priority first; between equals, the one furthest right. `Fit` columns go before any `Fill` one.
  const candidates = A.sort(
    A.filter(
      A.map(columns, (column, index) => ({ column, index })),
      ({ column, index }) => index > 0 && !column.keep
    ),
    (
      a: { readonly column: SizedColumn; readonly index: number },
      b: { readonly column: SizedColumn; readonly index: number }
    ) =>
      a.column.size !== b.column.size
        ? ColumnSize.match(a.column.size, { Fit: (): Ordering.Ordering => -1, Fill: (): Ordering.Ordering => 1 })
        : Num.sign(a.column.priority - b.column.priority || b.index - a.index)
  )
  const empty = HashSet.empty<string>()
  const folds = Iterable.unfold({ index: 0, folded: empty }, ({ index, folded }) => {
    const candidate = A.get(candidates, index)
    if (O.isNone(candidate) || total(folded) <= room) return O.none()
    const next = HashSet.add(folded, candidate.value.column.id)
    return O.some([next, { index: index + 1, folded: next }])
  })
  const folded = Iterable.reduce(folds, empty, (_, next) => next)
  const shown = A.filter(columns, (column) => !HashSet.has(folded, column.id))
  const used = total(folded)
  const scrolls = used > room
  const fills = A.filter(shown, (column) => ColumnSize.is.Fill(column.size))
  // What is left over goes to the `Fill` columns in equal parts; with none, the first column takes it.
  const extra = scrolls ? 0 : room - used
  const share = A.isReadonlyArrayEmpty(fills) ? 0 : Math.floor(extra / fills.length)
  const flex = A.head(fills).pipe(
    O.orElse(() => A.head(shown)),
    O.map((column) => column.id)
  )
  return ColumnPlan.make({
    shown: A.map(shown, (column) => ({
      id: column.id,
      width: ColumnSize.match(column.size, {
        Fill: () => column.need + share,
        Fit: () => (A.isReadonlyArrayEmpty(fills) && O.contains(flex, column.id) ? column.need + extra : column.need)
      })
    })),
    flex,
    folded: A.map(
      A.filter(columns, (column) => HashSet.has(folded, column.id)),
      (column) => column.id
    ),
    minWidth: used,
    scrolls
  })
}

/**
 * A column's priority as the rule reads it: its own number, else 1 for a `core` column and 0 for the rest.
 *
 * @category getters
 */
export const priorityOf = (column: { readonly priority: O.Option<number>; readonly core: boolean }): number =>
  O.match(column.priority, { onNone: () => (column.core ? 1 : 0), onSome: (priority) => priority })
