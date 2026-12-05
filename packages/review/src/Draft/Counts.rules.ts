/**
 * The review's counts and the groups of fixes already made, worked out from the rows as they stand: the counts must
 * add up to the rows in the file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { Gathered } from "./Groups.rules.ts"
import { fixGroupOf, gathered } from "./Groups.rules.ts"
import { AppliedHow } from "./values/AppliedHow.value.ts"
import { CellMark } from "./values/CellMark.value.ts"
import type { Counts } from "./values/Counts.value.ts"
import { completeCounts } from "./values/Counts.value.ts"
import type { FixGroup } from "./values/FixGroup.value.ts"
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
  const kinds = MutableHashMap.empty<string, number>()
  let unfixable = 0
  let blocked = 0
  let ready = 0
  let out = 0
  let stored = 0
  let applied = 0
  for (const view of views) {
    RowView.match(view, {
      Out: () => {
        out += 1
      },
      Stored: () => {
        stored += 1
      },
      Ready: () => {
        ready += 1
      },
      Cannot: () => {
        unfixable += 1
      },
      Needs: (view) => {
        if (view.blocked) {
          blocked += 1
          return
        }
        const kind = view.problem.kind
        const seen = MutableHashMap.get(kinds, kind)
        if (O.isSome(seen)) MutableHashMap.set(kinds, kind, seen.value + 1)
        else MutableHashMap.set(kinds, kind, 1)
      }
    })
    for (const fix of view.row.applied) {
      if (O.exists(O.fromUndefinedOr(view.marks[fix.column]), byRule)) applied += 1
    }
  }
  return completeCounts({ unfixable, blocked, ready, out, stored, kinds: HashMap.fromIterable(kinds), applied })
}

/**
 * The rule fixes in force, grouped the same way, so a group can be undone at once.
 *
 * @category getters
 */
export function appliedGroups(views: ReadonlyArray<RowView>): ReadonlyArray<FixGroup> {
  const found = MutableHashMap.empty<string, Gathered>()
  for (const view of views) {
    for (const fix of view.row.applied) {
      const applied = O.filter(R.get(view.marks, fix.column), fromFix)
      if (O.isNone(applied)) continue
      const mark = applied.value
      const id = O.match(fix.group, { onNone: () => `${fix.column}:${fix.to}`, onSome: (group) => group })
      const seen = MutableHashMap.get(found, id)
      if (O.isSome(seen)) seen.value.add(view.row.id, mark.from, fix)
      else MutableHashMap.set(found, id, gathered({ fix, rowId: view.row.id, from: mark.from }))
    }
  }
  return A.map(A.fromIterable(found), fixGroupOf)
}
