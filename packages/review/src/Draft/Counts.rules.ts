/**
 * The review's counts and the groups of fixes already made, worked out from the rows as they stand: the counts must
 * add up to the rows in the file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { variantsOf } from "./Groups.rules.ts"
import { AppliedHow } from "./values/AppliedHow.value.ts"
import { CellMark } from "./values/CellMark.value.ts"
import type { Counts } from "./values/Counts.value.ts"
import { completeCounts } from "./values/Counts.value.ts"
import { FixGroup } from "./values/FixGroup.value.ts"
import { RowView } from "./values/RowView.value.ts"

// ---------------------------------------------------------------------------------------------------------------
// Counts, filters, groups
// ---------------------------------------------------------------------------------------------------------------

/** A value a rule put in force by itself, which the person neither typed nor accepted. */
const byRule = (mark: CellMark): boolean => CellMark.guards.Applied(mark) && AppliedHow.guards.Ruled(mark.how)

/** A value in force that came from a fix: a rule's own, or one the person accepted. */
const fromFix = (mark: CellMark): boolean =>
  CellMark.guards.Applied(mark) && AppliedHow.isAnyOf(["Accepted", "Ruled"])(mark.how)

/**
 * Needs + cannot + ready + out + stored = total, and the kinds add up to needs.
 *
 * @category getters
 */
export function count(views: ReadonlyArray<RowView>): Counts {
  const totals = A.reduce(
    views,
    { unfixable: 0, blocked: 0, ready: 0, out: 0, stored: 0, kinds: HashMap.empty<string, number>(), applied: 0 },
    (totals, view) => {
      const applied = A.countBy(view.row.applied, (fix) => O.exists(O.fromUndefinedOr(view.marks[fix.column]), byRule))
      const counted = { ...totals, applied: totals.applied + applied }
      return RowView.match(view, {
        Out: () => ({ ...counted, out: totals.out + 1 }),
        Stored: () => ({ ...counted, stored: totals.stored + 1 }),
        Ready: () => ({ ...counted, ready: totals.ready + 1 }),
        Cannot: () => ({ ...counted, unfixable: totals.unfixable + 1 }),
        Needs: (view) => ({
          ...counted,
          blocked: totals.blocked + (view.blocked ? 1 : 0),
          kinds: view.blocked
            ? totals.kinds
            : HashMap.modifyAt(totals.kinds, view.problem.kind, (seen) => O.some(O.isSome(seen) ? seen.value + 1 : 1))
        })
      })
    }
  )
  return completeCounts(totals)
}

/**
 * The rule fixes in force, grouped the same way, so a group can be undone at once.
 *
 * @category getters
 */
export function appliedGroups(views: ReadonlyArray<RowView>): ReadonlyArray<FixGroup> {
  const fixes = A.flatMap(views, (view) =>
    A.filterMap(
      view.row.applied,
      Filter.fromPredicateOption((fix) =>
        R.get(view.marks, fix.column).pipe(
          O.filter(fromFix),
          O.map((mark) => ({
            id: O.getOrElse(fix.group, () => `${fix.column}:${fix.to}`),
            fix,
            rowId: view.row.id,
            from: mark.from
          }))
        )
      )
    )
  )
  // Prefix record keys so numeric group IDs also stay in first-seen order.
  return R.collect(
    A.groupBy(fixes, ({ id }) => `:${id}`),
    (_id, group) => {
      const first = A.headNonEmpty(group)
      return FixGroup.fromFix(first.fix, {
        id: first.id,
        heading: O.isSome(first.fix.label)
          ? { kind: "Labelled", label: first.fix.label.value }
          : { kind: A.some(group, ({ fix }) => fix.to !== first.fix.to) ? "Mixed" : "Value" },
        variants: variantsOf(A.map(group, ({ from }) => from)),
        rowIds: A.map(group, ({ rowId }) => rowId)
      })
    }
  )
}
