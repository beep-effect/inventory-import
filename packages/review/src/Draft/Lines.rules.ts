/**
 * What the table and the phone draw from the rows as they stand: the table's lines, the phone's queue, the work list
 * beside the table, and where "Next problem" goes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import { kindCount, waitingGroups } from "./Groups.rules.ts"
import type { Counts } from "./values/Counts.value.ts"
import type { Entry } from "./values/Entry.value.ts"
import type { FixGroup } from "./values/FixGroup.value.ts"
import type { QueueEntry } from "./values/QueueEntry.value.ts"
import { RowView, openProblem } from "./values/RowView.value.ts"
import { WorkItem } from "./values/WorkItem.value.ts"

// Resolve Fix only after the modules in the review schema cycle have loaded.
let fixEquivalence = () => {
  const compare = S.toEquivalence(Fix)
  fixEquivalence = () => compare
  return compare
}

/**
 * Two fixes that say the same thing. A rule's fix held back as a proposal is a checked copy of the row's own
 * (`Problem.make`), so the two are told to be one by what they say, never by being one object.
 */
const sameFix: {
  (right: Fix): (left: Fix) => boolean
  (left: Fix, right: Fix): boolean
} = dual(2, (left: Fix, right: Fix): boolean => fixEquivalence()(left, right))

/**
 * The table's lines while one kind of problem (or the rules' own fixes) is on screen: each group of identical fixes
 * as a heading with its rows under it, then the rows that belong to no group.
 *
 * @category getters
 */
export function entries(input: {
  readonly list: ReadonlyArray<RowView>
  readonly groups: ReadonlyArray<FixGroup>
  readonly applied: boolean
}): ReadonlyArray<Entry> {
  const rows = (views: ReadonlyArray<RowView>): ReadonlyArray<Entry> =>
    A.map(views, (view): Entry => ({ type: "Row", view }))
  if (A.isReadonlyArrayEmpty(input.groups)) return rows(input.list)
  const owner = MutableHashMap.empty<string, string>()
  for (const group of input.groups) for (const rowId of group.rowIds) MutableHashMap.set(owner, rowId, group.id)
  const byOwner = MutableHashMap.empty<string, Array<RowView>>()
  const unowned: Array<RowView> = []
  for (const view of input.list) {
    O.match(MutableHashMap.get(owner, view.row.id), {
      onNone: () => unowned.push(view),
      onSome: (id) => {
        const bucket = MutableHashMap.get(byOwner, id)
        if (O.isSome(bucket)) bucket.value.push(view)
        else MutableHashMap.set(byOwner, id, [view])
      }
    })
  }
  return [
    ...A.flatMap(input.groups, (group): ReadonlyArray<Entry> => [
      { type: "Group", group, applied: input.applied === true },
      ...O.match(MutableHashMap.get(byOwner, group.id), { onNone: A.empty<Entry>, onSome: rows })
    ]),
    ...rows(unowned)
  ]
}

/**
 * "Needs you" as the table shows it: one heading per problem kind in the caller's order, then that kind's groups of
 * identical fixes (each a decision of its own, above its rows), then its other rows. A collapsed kind keeps its
 * heading and count and hides its rows.
 *
 * @category getters
 */
export function sections(input: {
  readonly list: ReadonlyArray<RowView>
  readonly groups: ReadonlyArray<FixGroup>
  readonly problemKinds: ReadonlyArray<ProblemKind>
  readonly collapsed: {
    (hasGroups: boolean): (kind: ProblemKind) => boolean
    (kind: ProblemKind, hasGroups: boolean): boolean
  }
}): ReadonlyArray<Entry> {
  return A.flatMap(input.problemKinds, (kind): ReadonlyArray<Entry> => {
    const rows = A.filter(input.list, (view) => O.exists(openProblem(view), (problem) => problem.kind === kind.id))
    if (A.isReadonlyArrayEmpty(rows)) return []
    const groups = A.filter(input.groups, (group) => group.kind === kind.id)
    const collapsed = input.collapsed(kind, A.isReadonlyArrayNonEmpty(groups))
    const safe = A.map(
      A.filter(rows, (view) =>
        O.exists(O.flatMap(openProblem(view), Problem.fixOf), (fix) => A.containsWith(sameFix)(view.row.applied, fix))
      ),
      (view) => view.row.id
    )
    const heading: Entry = { type: "Kind", kind, rowIds: A.map(rows, (view) => view.row.id), safe, collapsed }
    if (collapsed) return [heading]
    const lines = entries({ applied: false, list: rows, groups })
    // The rows of no group come last. Straight after a group's rows they read as part of it ("1 row" over six),
    // so a line of their own says where the group ends.
    const grouped = MutableHashSet.fromIterable(A.flatMap(groups, (group) => group.rowIds))
    const loose = A.length(A.filter(rows, (view) => !MutableHashSet.has(grouped, view.row.id)))
    if (A.isReadonlyArrayEmpty(groups) || loose === 0) return [heading, ...lines]
    return [heading, ...A.dropRight(lines, loose), { type: "Rest", count: loose }, ...A.takeRight(lines, loose)]
  })
}

/**
 * The phone's decisions, one at a time: a group counts as one decision and its rows are not asked again, unless the
 * person chose to go through that group row by row (`split`). Then every other row that needs them, in file order.
 *
 * @category getters
 */
export function queue(input: {
  readonly views: ReadonlyArray<RowView>
  readonly split: Iterable<string>
  /** The rows that cannot be imported as written (`RowView.blocked`) instead of the decisions: each one by itself. */
  readonly blocked: boolean
}): ReadonlyArray<QueueEntry> {
  if (input.blocked === true) {
    return A.map(
      A.filter(input.views, (view) => RowView.guards.Needs(view) && view.blocked),
      (view): QueueEntry => ({ type: "Row", view })
    )
  }
  const split = HashSet.fromIterable(input.split)
  const groups = A.filter(
    waitingGroups({ kind: O.none(), views: input.views }),
    (group) => !HashSet.has(split, group.id)
  )
  const covered = MutableHashSet.fromIterable(A.flatMap(groups, (group) => group.rowIds))
  return [
    ...A.map(groups, (group): QueueEntry => ({ type: "Group", group, applied: false })),
    ...A.map(
      A.filter(
        input.views,
        (view) => RowView.guards.Needs(view) && !view.blocked && !MutableHashSet.has(covered, view.row.id)
      ),
      (view): QueueEntry => ({ type: "Row", view })
    )
  ]
}

/**
 * The next undecided row after `afterId` in `list`, wrapping round; undefined when none is left.
 *
 * @category getters
 */
export function nextProblem(input: {
  readonly list: ReadonlyArray<RowView>
  readonly afterId: O.Option<string>
  readonly back: boolean
}): O.Option<string> {
  const list = input.list
  const start = O.match(
    A.findFirstIndex(list, (view) => O.contains(input.afterId, view.row.id)),
    { onNone: () => -1, onSome: (index) => index }
  )
  for (let step = 1; step <= list.length; step += 1) {
    const index = input.back === true ? start - step : start + step
    const next = O.filter(
      A.get(list, ((index % list.length) + list.length) % list.length),
      (view) => RowView.guards.Needs(view) && !O.contains(input.afterId, view.row.id)
    )
    if (O.isSome(next)) return O.some(next.value.row.id)
  }
  return O.none()
}

/**
 * The work list beside the table: every problem kind that has rows waiting, or had some since the review opened
 * (`seen`), in the caller's order, each with how many are left. A kind that is finished stays, ticked, so the person
 * sees the list go down instead of lines disappearing. The `left` counts add up to `counts.needs`.
 *
 * @category getters
 */
export function workList(input: {
  readonly counts: Counts
  readonly problemKinds: ReadonlyArray<ProblemKind>
  readonly seen: HashSet.HashSet<string>
}): ReadonlyArray<WorkItem> {
  return A.flatMap(input.problemKinds, (kind) => {
    const left = kindCount(input.counts, kind.id)
    return left > 0 || HashSet.has(input.seen, kind.id) ? [WorkItem.make({ kind, left, done: left === 0 })] : []
  })
}

/**
 * The kind "Next problem" goes to once `from` has no row left: the next kind down the list with rows waiting, then
 * from the top. Undefined when nothing is left anywhere.
 *
 * @category getters
 */
export function nextKind(input: {
  readonly list: ReadonlyArray<WorkItem>
  readonly from: O.Option<string>
}): O.Option<string> {
  const order = O.match(
    A.findFirstIndex(input.list, (item) => O.contains(input.from, item.kind.id)),
    {
      onNone: () => input.list,
      onSome: (at) => A.appendAll(A.drop(input.list, at + 1), A.take(input.list, at + 1))
    }
  )
  return O.map(
    A.findFirst(order, (item) => item.left > 0),
    (item) => item.kind.id
  )
}

/**
 * How many decisions are left: one per group of identical fixes, one per other row that needs the person. The same
 * number the phone counts its cards by, so "Decision 2 of 60" and "59 decisions left" agree.
 *
 * @category getters
 */
export const decisionsLeft: {
  /**
   * Data-last. Omitting blocked rows from the decision queue.
   *
   * **Example** (Omitting blocked rows from the decision queue)
   *
   * ```ts
   * import { decisionsLeft } from "@inventory/review/Draft/Lines.rules"
   * import { type RowView } from "@inventory/review/Draft/values/RowView.value"
   * import { Problem } from "@inventory/review/Region/values/Problem.value"
   * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   *
   * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
   * const cells = totalCells([{ id: "sku" }], row.cells)
   * const view: RowView = { status: "Needs", row, cells, original: cells, written: row.cells, marks: {}, problem: Problem.make({ kind: "missing" }), blocked: false }
   *
   * decisionsLeft([])([{ ...view, blocked: true }]) // => 0
   * ```
   */
  (split: Iterable<string>): (views: ReadonlyArray<RowView>) => number
  /**
   * Data-first. Counting an ungrouped row waiting for a decision.
   *
   * **Example** (Counting an ungrouped row waiting for a decision)
   *
   * ```ts
   * import { decisionsLeft } from "@inventory/review/Draft/Lines.rules"
   * import { type RowView } from "@inventory/review/Draft/values/RowView.value"
   * import { Problem } from "@inventory/review/Region/values/Problem.value"
   * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   *
   * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
   * const cells = totalCells([{ id: "sku" }], row.cells)
   * const view: RowView = { status: "Needs", row, cells, original: cells, written: row.cells, marks: {}, problem: Problem.make({ kind: "missing" }), blocked: false }
   *
   * decisionsLeft([view], []) // => 1
   * ```
   */
  (views: ReadonlyArray<RowView>, split: Iterable<string>): number
} = dual(
  2,
  (views: ReadonlyArray<RowView>, split: Iterable<string>): number => queue({ blocked: false, views, split }).length
)

/**
 * How far through the decisions the person is: how many are done and how many there are in all. More can need the
 * person than when the queue opened (rows put back from "Left out", a value typed that brings up another problem):
 * the total grows with them, so nothing runs below empty. `done + left = all`, so the card's "Decision 2 of 60" and
 * the footer's "59 decisions left" agree.
 *
 * @category getters
 */
export const decided = (progress: {
  readonly total: number
  readonly left: number
}): { readonly done: number; readonly all: number } => {
  const done = Math.max(0, progress.total - progress.left)
  return { done, all: done + progress.left }
}
