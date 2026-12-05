/**
 * The rows a filter shows, a kind's count, and the groups of identical fixes: what one accept may touch.
 * Read by its key, `@inventory/review/Draft/Groups.rules`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, identity, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { FilterId } from "../Region/values/FilterId.value.ts"
import type { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import { ReviewText } from "./ReviewText.rules.ts"
import { CountStart } from "./values/CountStart.value.ts"
import type { Counts } from "./values/Counts.value.ts"
import { FixGroup } from "./values/FixGroup.value.ts"
import type { GroupHeading } from "./values/GroupHeading.value.ts"
import { RowView, countedCannot } from "./values/RowView.value.ts"
import { originText } from "./values/TotalCells.value.ts"

/**
 * Undecided rows of one problem kind: none when the kind has no row waiting.
 *
 * @category getters
 */
export const kindCount: {
  /**
   * Data-last. Reading a kind with no pending rows.
   *
   * **Example** (Reading a kind with no pending rows)
   *
   * ```ts
   * import { kindCount } from "@inventory/review/Draft/Groups.rules"
   * import { completeCounts } from "@inventory/review/Draft/values/Counts.value"
   * import * as HashMap from "effect/HashMap"
   *
   * const counts = completeCounts({ kinds: HashMap.make(["missing", 3]), blocked: 0, ready: 1, out: 0, stored: 0, applied: 0, unfixable: 0 })
   *
   * kindCount("duplicate")(counts) // => 0
   * ```
   */
  (kind: string): (counts: Counts) => number
  /**
   * Data-first. Counting rows waiting on a missing value.
   *
   * **Example** (Counting rows waiting on a missing value)
   *
   * ```ts
   * import { kindCount } from "@inventory/review/Draft/Groups.rules"
   * import { completeCounts } from "@inventory/review/Draft/values/Counts.value"
   * import * as HashMap from "effect/HashMap"
   *
   * const counts = completeCounts({ kinds: HashMap.make(["missing", 3]), blocked: 0, ready: 1, out: 0, stored: 0, applied: 0, unfixable: 0 })
   *
   * kindCount(counts, "missing") // => 3
   * ```
   */
  (counts: Counts, kind: string): number
} = dual(2, (counts: Counts, kind: string): number =>
  counts.kinds.pipe(HashMap.get(kind), O.match({ onNone: () => CountStart.make({}).value, onSome: identity }))
)

/**
 * The rows a filter shows, in file order. A problem kind narrows the needs view only.
 *
 * @category getters
 */
export function visible(input: {
  readonly views: ReadonlyArray<RowView>
  readonly filter: FilterId
  readonly kind: O.Option<string>
}): ReadonlyArray<RowView> {
  const { views } = input
  return FilterId.match(input.filter, {
    All: () => views,
    Auto: () => A.filter(views, (view) => RowView.guards.Ready(view) && O.contains(view.decided, "Auto")),
    // A row that must have a value typed first is listed under "cannot", though it still takes answers.
    Cannot: () => A.filter(views, countedCannot),
    Needs: () =>
      A.filter(
        views,
        (view) =>
          RowView.guards.Needs(view) &&
          !view.blocked &&
          (O.isNone(input.kind) || O.contains(input.kind, view.problem.kind))
      ),
    Ready: () => A.filter(views, RowView.guards.Ready),
    Out: () => A.filter(views, RowView.guards.Out),
    Stored: () => A.filter(views, RowView.guards.Stored)
  })
}

/**
 * A group being gathered: its fix, its rows and the file's spelling on each.
 *
 * @category models
 */
export type Gathered = {
  readonly fix: Fix
  readonly rowIds: ReadonlyArray<string>
  readonly froms: ReadonlyArray<string>
  readonly mixed: boolean
  readonly add: {
    (from: string, fix: Fix): (rowId: string) => void
    (rowId: string, from: string, fix: Fix): void
  }
}

/**
 * Collects a group's rows locally, without copying the accumulated rows for each fix.
 *
 * @category constructors
 */
export const gathered = (input: { readonly fix: Fix; readonly rowId: string; readonly from: string }): Gathered => {
  const { fix } = input
  const rowIds: A.NonEmptyArray<string> = [input.rowId]
  const froms: A.NonEmptyArray<string> = [input.from]
  let mixed = false
  return {
    fix,
    rowIds,
    froms,
    get mixed() {
      return mixed
    },
    add: dual(3, (rowId: string, from: string, next: Fix): void => {
      rowIds.push(rowId)
      froms.push(from)
      if (next.to !== fix.to) mixed = true
    })
  }
}

/**
 * How a group's heading names its change: by the caller's label when it gave one; with none, by no value when its
 * rows end in different values (one value named for rows that get different ones would be false), or by its value.
 *
 * @category getters
 */
export const headingOf = (group: Pick<Gathered, "fix" | "mixed">): GroupHeading =>
  O.match(group.fix.label, {
    onSome: (label): GroupHeading => ({ kind: "Labelled", label }),
    onNone: (): GroupHeading => (group.mixed ? { kind: "Mixed" } : { kind: "Value" })
  })

/**
 * Count the occurrences of each original cell spelling in a group.
 *
 * @category getters
 */
export const variantsOf = (
  froms: ReadonlyArray<string>
): ReadonlyArray<{ readonly from: string; readonly count: number }> => {
  const tally = A.reduce(froms, HashMap.empty<string, number>(), (counts, from) =>
    HashMap.modifyAt(counts, from, (count) => O.some(O.isSome(count) ? count.value + 1 : 1))
  )
  const unique = A.dedupe(froms)
  return pipe(
    A.map(unique, (from) => ({ from, count: HashMap.getUnsafe(tally, from) })),
    A.sort(Order.mapInput(Order.flip(Order.Number), (variant: { readonly count: number }) => variant.count))
  )
}

/**
 * The display fields shared by a waiting or already applied group.
 *
 * @category getters
 */
export const fixGroupOf = ([id, group]: readonly [string, Omit<Gathered, "add">]): FixGroup =>
  FixGroup.fromFix(group.fix, {
    id,
    heading: headingOf(group),
    variants: variantsOf(group.froms),
    rowIds: group.rowIds
  })

/**
 * The grouped fixes still waiting, largest first. Only undecided rows whose open problem carries a grouped fix are
 * in a group, so accepting one can never touch a row the person already decided.
 *
 * @category getters
 */
export function waitingGroups(input: {
  readonly views: ReadonlyArray<RowView>
  readonly kind: O.Option<string>
}): ReadonlyArray<FixGroup> {
  const rows = Iterable.filterMap(
    input.views,
    Filter.fromPredicateOption((view) => {
      // A row that cannot be imported as written is never part of a one-press group.
      if (!RowView.guards.Needs(view) || view.blocked) return O.none()
      if (O.exists(input.kind, (kind) => kind !== view.problem.kind)) return O.none()
      return O.flatMap(Problem.fixOf(view.problem), (fix) =>
        O.map(fix.group, (groupId) => ({
          groupId,
          fix,
          rowId: view.row.id,
          from: originText(view.original, fix.column)
        }))
      )
    })
  )
  // Prefix the record keys so integer-like ids also enumerate in the order first seen.
  const groups = A.groupBy(rows, (row): string => `:${row.groupId}`)
  return pipe(
    A.map(R.values(groups), (group) => {
      const { groupId, fix } = A.headNonEmpty(group)
      return fixGroupOf([
        groupId,
        {
          fix,
          rowIds: A.map(group, (row) => row.rowId),
          froms: A.map(group, (row) => row.from),
          mixed: A.some(group, (row) => row.fix.to !== fix.to)
        }
      ])
    }),
    A.sort(Order.mapInput(Order.flip(Order.Number), (group: FixGroup) => group.rowIds.length))
  )
}

/**
 * "ea (6) · each (3)": the spellings in a group with their row counts.
 *
 * @category formatting
 */
export const variantsText: {
  /**
   * Data-last. Formatting nonempty spellings while retaining the empty label.
   *
   * **Example** (Formatting nonempty spellings while retaining the empty label)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import { fixGroupOf, gathered, variantsText } from "@inventory/review/Draft/Groups.rules"
   * import { Fix } from "@inventory/review/Region/values/Fix.value"
   * import { Why } from "@inventory/review/Region/values/Why.value"
   * import * as O from "effect/Option"
   *
   * const fix = Fix.make({ column: "unit", confidence: O.none(), to: "EA", kind: "Fix", why: Why.make({ basis: "File heading" }) })
   * const group = gathered({ fix, rowId: "row-1", from: "ea" })
   * group.add("row-2", "ea", fix)
   * group.add("row-3", "", fix)
   * const summary = fixGroupOf(["unit", group])
   *
   * variantsText(Str.toUpperCase)(summary) // => "EA (2) · empty (1)"
   * ```
   */
  (display: (value: string) => string): (group: FixGroup) => string
  /**
   * Data-first. Listing source spellings in order of frequency.
   *
   * **Example** (Listing source spellings in order of frequency)
   *
   * ```ts
   * import { fixGroupOf, gathered, variantsText } from "@inventory/review/Draft/Groups.rules"
   * import { Fix } from "@inventory/review/Region/values/Fix.value"
   * import { Why } from "@inventory/review/Region/values/Why.value"
   * import * as O from "effect/Option"
   *
   * const fix = Fix.make({ column: "unit", confidence: O.none(), to: "EA", kind: "Fix", why: Why.make({ basis: "File heading" }) })
   * const group = gathered({ fix, rowId: "row-1", from: "ea" })
   * group.add("row-2", "ea", fix)
   * group.add("row-3", "", fix)
   * const summary = fixGroupOf(["unit", group])
   *
   * variantsText(summary, (text) => text) // => "ea (2) · empty (1)"
   * ```
   */
  (group: FixGroup, display: (value: string) => string): string
} = dual(2, (group: FixGroup, display: (value: string) => string): string =>
  A.join(
    A.map(
      group.variants,
      (variant) => `${Str.isEmpty(variant.from) ? spellingOf(variant.from) : display(variant.from)} (${variant.count})`
    ),
    " · "
  )
)

/**
 * A value from the file as the person can tell it apart: "empty" for nothing, and quotation marks around a value
 * with spaces at its ends, because `Foot ` beside `Foot` otherwise reads as no change at all.
 *
 * @category getters
 */
export const spellingOf = (from: string): string =>
  Str.isEmpty(from) ? "empty" : from !== ReviewText.comparison(from) ? `“${from}”` : from
