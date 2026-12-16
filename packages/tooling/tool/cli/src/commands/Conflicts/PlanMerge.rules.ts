/**
 * The merge driver's rules for a plan, pure: a plan cut into its prose and its tables' rows, the rows of one table
 * merged by their first cell, and the rows put back where their markers stand. Two sides that each change a status
 * cell of rows next to each other, or each add a row at a table's end, merge clean; a row both sides change
 * differently is left in conflict between git's markers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Equivalence from "effect/Equivalence"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { MarkdownTableRow } from "../../Text.schema.ts"
import { isRule } from "../Docs/PlanStatus.check.ts"
import { CutPlan, MergedRows } from "./Conflicts.schema.ts"
import { tableMarker } from "./Driver.data.ts"

/** The cells of a table's row; nothing when the line is not a row. */

/** A row's first cell, by which the same row is found on each side. */
const keyOf = (line: string): string =>
  pipe(
    MarkdownTableRow.decodeOption(line),
    O.flatMap(A.head),
    O.map(Str.trim),
    O.getOrElse(() => line)
  )

/** A first cell read as its leading number and the rest, so `9` comes before `10` and `5` before `5b`. */
const numberOf = (key: string): readonly [number, string] => {
  const digits = /^\d+/.exec(key)
  return digits === null ? [Number.POSITIVE_INFINITY, key] : [Number(digits[0]), Str.slice(digits[0].length)(key)]
}

/** Whether the first cell `left` comes before `right` in a plan's order of steps. */
const before = ({ left, right }: { readonly left: string; readonly right: string }): boolean => {
  const [leftNumber, leftRest] = numberOf(left)
  const [rightNumber, rightRest] = numberOf(right)
  return leftNumber === rightNumber ? leftRest < rightRest : leftNumber < rightNumber
}

/** The row with this first cell, if the side has one. */
const rowOf = ({ rows, key }: { readonly rows: ReadonlyArray<string>; readonly key: string }): O.Option<string> =>
  A.findFirst(rows, (row) => keyOf(row) === key)

/** Whether the line at `at` opens a table: a row, and a rule under it. */
const opensTable = ({ lines, at }: { readonly lines: ReadonlyArray<string>; readonly at: number }): boolean =>
  pipe(
    A.get(lines, at),
    O.exists((line) => O.isSome(MarkdownTableRow.decodeOption(line)))
  ) && pipe(A.get(lines, at + 1), O.exists(isRule))

/**
 * The heading row of each table of a plan, in the order they are found.
 *
 * @category getters
 */
export const headingsOf = (text: string): ReadonlyArray<string> => {
  const lines = Str.split("\n")(text)
  return A.filter(lines, (_, at) => opensTable({ lines, at }))
}

/**
 * The headings a merge can cut on: each heading row this side has once that the other two sides have once too. A
 * table only one side has, or a heading repeated, stays in the prose and is merged as text.
 *
 * @category getters
 */
export const commonHeadings = ({ base, ours, theirs }: Sides<string>): ReadonlyArray<string> => {
  const once = (text: string) => (heading: string) =>
    A.length(A.filter(headingsOf(text), (one) => one === heading)) === 1
  return A.filter(headingsOf(ours), (heading) => once(ours)(heading) && once(base)(heading) && once(theirs)(heading))
}

/**
 * A plan's text cut for merging: each table whose heading row is one of `headings` keeps its heading and rule, and
 * its rows become one marker line, numbered by the heading's place in `headings`; the rows of each are returned in
 * that order. Every other table stays in the text.
 *
 * @category converting
 */
export const cutPlan = ({ text, headings }: { readonly text: string; readonly headings: ReadonlyArray<string> }) => {
  const lines = Str.split("\n")(text)
  const sections = A.unfold<
    number,
    {
      readonly kept: ReadonlyArray<string>
      readonly table: O.Option<readonly [number, ReadonlyArray<string>]>
    }
  >(0, (at) =>
    O.map(A.get(lines, at), (here) => {
      const index = A.findFirstIndex(headings, (heading) => heading === here)
      if (O.isNone(index) || !opensTable({ lines, at })) return [{ kept: [here], table: O.none() }, at + 1] as const
      const rule = O.getOrElse(A.get(lines, at + 1), () => "")
      const rows = A.unfold(at + 2, (row) =>
        A.get(lines, row).pipe(
          O.filter((line) => O.isSome(MarkdownTableRow.decodeOption(line))),
          O.map((line) => [line, row + 1] as const)
        )
      )
      return [
        { kept: [here, rule, tableMarker(index.value)], table: O.some([index.value, rows] as const) },
        at + 2 + A.length(rows)
      ] as const
    })
  )
  const tables = A.getSomes(A.map(sections, ({ table }) => table))
  return CutPlan.make({
    skeleton: A.join(
      A.flatMap(sections, ({ kept }) => kept),
      "\n"
    ),
    tables: A.map(headings, (_, index) =>
      A.findFirst(tables, ([at]) => at === index).pipe(
        O.map(([, rows]) => rows),
        O.getOrElse(A.empty<string>)
      )
    )
  })
}

/**
 * Whether no two rows of a table share a first cell, so each row is known by it.
 *
 * @category predicates
 */
export const keyedOnce = (rows: ReadonlyArray<string>): boolean =>
  A.length(A.dedupe(A.map(rows, keyOf))) === A.length(rows)

/** The three sides of one thing, the base first. */
interface Sides<T> {
  readonly base: T
  readonly ours: T
  readonly theirs: T
}

/** One value merged three ways: taken where one side kept the base, nothing where the two changed it differently. */
const threeWay = <T>({
  base,
  ours,
  theirs,
  same
}: Sides<T> & { readonly same: Equivalence.Equivalence<T> }): O.Option<T> =>
  same(ours, theirs) ? O.some(ours) : same(ours, base) ? O.some(theirs) : same(theirs, base) ? O.some(ours) : O.none()

/** Two rows the same, or both missing. */
const sameRow: Equivalence.Equivalence<O.Option<string>> = O.makeEquivalence(Str.Equivalence)

/** Two rows both sides changed, merged cell by cell when they have the same columns and no cell changed twice. */
const cellMerge = ({ base, ours, theirs }: Sides<string>): O.Option<string> => {
  const cells = {
    base: MarkdownTableRow.decodeOption(base),
    ours: MarkdownTableRow.decodeOption(ours),
    theirs: MarkdownTableRow.decodeOption(theirs)
  }
  if (O.isNone(cells.base) || O.isNone(cells.ours) || O.isNone(cells.theirs)) return O.none()
  const [b, o, t] = [cells.base.value, cells.ours.value, cells.theirs.value]
  if (A.length(o) !== A.length(b) || A.length(t) !== A.length(b)) return O.none()
  const merged = A.map(b, (cell, index) =>
    threeWay({
      base: cell,
      ours: pipe(
        A.get(o, index),
        O.getOrElse(() => cell)
      ),
      theirs: pipe(
        A.get(t, index),
        O.getOrElse(() => cell)
      ),
      same: Str.Equivalence
    })
  )
  return pipe(
    O.all(merged),
    O.map((all) => `| ${A.join(all, " | ")} |`)
  )
}

/** One row of the merged table: its line or lines, and whether it is left in conflict. */
const mergeRow = ({ base, ours, theirs }: Sides<O.Option<string>>): readonly [ReadonlyArray<string>, boolean] => {
  const plain = threeWay({ base, ours, theirs, same: sameRow })
  if (O.isSome(plain)) return [O.toArray(plain.value), false]
  if (O.isSome(base) && O.isSome(ours) && O.isSome(theirs)) {
    const cells = cellMerge({ base: base.value, ours: ours.value, theirs: theirs.value })
    if (O.isSome(cells)) return [[cells.value], false]
  }
  return [["<<<<<<< ours", ...O.toArray(ours), "=======", ...O.toArray(theirs), ">>>>>>> theirs"], true]
}

/**
 * The order of the merged table's first cells: this side's order, and each first cell only the other side has put
 * after the one before it there, past the rows of this side alone that come before it in the plan's order of steps.
 */
const orderOf = ({ ours, theirs }: { readonly ours: ReadonlyArray<string>; readonly theirs: ReadonlyArray<string> }) =>
  A.reduce(theirs, ours, (order, key, index) => {
    if (A.contains(order, key)) return order
    const after = pipe(
      A.take(theirs, index),
      A.findLast((earlier) => A.contains(order, earlier)),
      O.flatMap((earlier) => A.findFirstIndex(order, (one) => one === earlier)),
      O.map(Num.increment),
      O.getOrElse(() => 0)
    )
    const past = A.takeWhile(
      A.drop(order, after),
      (one) => !A.contains(theirs, one) && before({ left: one, right: key })
    )
    return A.insertAt(order, after + A.length(past), key).pipe(O.getOrElse(() => A.append(order, key)))
  })

/**
 * One table's rows merged by their first cells: a row one side changed is taken, a row one side added is kept, both
 * sides' new rows at the table's end are both kept in the plan's order of steps, and a row both sides changed
 * differently, cell by cell, is left between git's markers.
 *
 * @category combinators
 */
export const mergeRows = ({ base, ours, theirs }: Sides<ReadonlyArray<string>>): MergedRows => {
  const keys = orderOf({
    ours: A.map(ours, keyOf),
    theirs: A.appendAll(
      A.map(theirs, keyOf),
      A.filter(A.map(base, keyOf), (key) => O.isNone(rowOf({ rows: theirs, key })))
    )
  })
  const merged = A.map(keys, (key) => ({
    key,
    row: mergeRow({
      base: rowOf({ rows: base, key }),
      ours: rowOf({ rows: ours, key }),
      theirs: rowOf({ rows: theirs, key })
    })
  }))
  return MergedRows.make({
    lines: A.flatMap(merged, ({ row: [lines] }) => lines),
    conflicted: A.map(
      A.filter(merged, ({ row: [, conflicted] }) => conflicted),
      ({ key }) => key
    )
  })
}

/**
 * The merged skeleton with each marker replaced by its table's merged rows, or nothing when a marker is not there
 * exactly once (git left it inside a conflict of the prose).
 *
 * @category combinators
 */
export const putBack = ({
  skeleton,
  tables
}: {
  readonly skeleton: string
  readonly tables: ReadonlyArray<MergedRows>
}): O.Option<string> => {
  const lines = Str.split("\n")(skeleton)
  const once = A.every(tables, (_, index) => A.length(A.filter(lines, (line) => line === tableMarker(index))) === 1)
  if (!once) return O.none()
  return O.some(
    A.join(
      A.flatMap(lines, (line) =>
        pipe(
          A.findFirstIndex(tables, (_, index) => line === tableMarker(index)),
          O.flatMap((index) => A.get(tables, index)),
          O.match({ onNone: () => [line], onSome: (table) => table.lines })
        )
      ),
      "\n"
    )
  )
}
