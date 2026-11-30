/**
 * The history of review decisions through the last change DraftRows has received whole.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { GroupPatches } from "../Review/values/GroupPatches.value.ts"
import { GroupRows } from "../Review/values/GroupRows.value.ts"
import { Row } from "../Row/Row.aggregate.ts"
import * as RowState from "../Row/Row.state.ts"
import * as RowDecided from "../Row/events/RowDecided.event.ts"
import * as StepUndone from "../Row/events/StepUndone.event.ts"
import { CUT } from "../values/Below.value.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { letGo, noLevel } from "../values/Level.value.ts"
import { DecisionHistory } from "./values/DecisionHistory.value.ts"
import { DecisionStep } from "./values/DecisionStep.value.ts"
import { DraftFact } from "./values/DraftFact.value.ts"
import { UndoLevel } from "./values/UndoLevel.value.ts"

type RowAct = DraftFact.Own
type GroupAct = DraftFact.Group & {
  readonly targets: ReadonlyArray<string>
  readonly redoes: O.Option<number>
}
type Act = RowAct | GroupAct
type HistoryInput = RowAct | GroupAct | DraftFact.Undone | DraftFact.Stood

const changeOf = (act: DraftFact): number => (DraftFact.guards.Own(act) ? act.act : act.change)
const actorOf = (act: Act): string => (DraftFact.guards.Own(act) ? act.actor : act.by)

const readRows = S.decodeOption(GroupRows)
const readFlags = S.decodeOption(FlagsText)
const readPatches = S.decodeOption(GroupPatches)

const addressedBy = (act: Act): ReadonlyArray<string> => (DraftFact.guards.Own(act) ? [act.row] : act.targets)

const sameTarget: {
  (earlier: Act): (act: Act) => boolean
  (act: Act, earlier: Act): boolean
} = dual(2, (act: Act, earlier: Act): boolean =>
  DraftFact.guards.Own(act)
    ? DraftFact.guards.Own(earlier) && act.row === earlier.row
    : DraftFact.guards.Group(earlier) && act.rows === earlier.rows && act.patch === earlier.patch
)

type RowHistory = {
  readonly state: RowState.Decided
  readonly under: O.Option<RowHistory>
}

const noBelow = ""
const notUndone = 0

const underOf = (row: RowHistory): UndoLevel["next"] =>
  row.state.below === CUT
    ? letGo
    : O.match(row.under, {
        onNone: () => noLevel,
        onSome: (prior) => prior.state.under
      })

const belowOf = (row: RowHistory): string =>
  row.state.below === CUT
    ? noBelow
    : O.match(row.under, {
        onNone: () => noBelow,
        onSome: (prior) => prior.state.below
      })

/** The two group streams can arrive in either order. Read a group only once its import count has arrived. */
const inputsOf: {
  (through: number): (facts: ReadonlyArray<DraftFact>) => ReadonlyArray<HistoryInput>
  (facts: ReadonlyArray<DraftFact>, through: number): ReadonlyArray<HistoryInput>
} = dual(2, (facts: ReadonlyArray<DraftFact>, through: number): ReadonlyArray<HistoryInput> => {
  const counts = HashMap.fromIterable(
    A.filterMap(facts, (fact) =>
      DraftFact.guards.Counted(fact) && fact.group ? Result.succeed([fact.change, fact] as const) : Result.failVoid
    )
  )
  const inputs = A.flatMap(facts, (fact): ReadonlyArray<HistoryInput> => {
    if (changeOf(fact) > through) return []
    if (DraftFact.isAnyOf(["Own", "Undone", "Stood"])(fact)) return [fact]
    if (!DraftFact.guards.Group(fact)) return []
    const counted = HashMap.get(counts, fact.change)
    const rows = readRows(fact.rows)
    if (O.isNone(counted) || O.isNone(rows) || O.isNone(readPatches(fact.patch))) return []
    const { redoes } = counted.value
    const targets = A.flatten(rows.value)
    return [{ ...fact, targets, redoes }]
  })
  const byChange = HashMap.fromIterable(A.map(inputs, (act) => [changeOf(act), act] as const))
  return A.sort(HashMap.values(byChange), Order.mapInput(Order.Number, changeOf))
})

/** Build the row seals and the person's Redo offers from the same ordered acts. */
export const decisionHistoryOf = ({
  importId,
  organizationId,
  facts,
  through
}: {
  readonly importId: ImportKey
  readonly organizationId: string
  readonly facts: ReadonlyArray<DraftFact>
  readonly through: number
}): ReadonlyArray<DecisionHistory> => {
  let rows = HashMap.empty<string, RowHistory>()
  let groups = HashMap.empty<string, GroupAct>()
  let undone = HashMap.empty<number, number>()
  let redo = HashMap.empty<number, Act>()
  let decisions = HashMap.empty<number, Act>()

  const tookBack = (act: Act, undo: number) => {
    const change = changeOf(act)
    undone = HashMap.set(undone, change, undo)
    redo = HashMap.set(redo, change, act)
  }
  const touched = (act: Act) => {
    const addressed = HashSet.fromIterable(addressedBy(act))
    redo = HashMap.filter(
      redo,
      (earlier) =>
        actorOf(earlier) === actorOf(act) || !A.some(addressedBy(earlier), (row) => HashSet.has(addressed, row))
    )
  }
  const decided = (act: Act) => {
    const actor = actorOf(act)
    const named = O.filter(
      O.flatMap(act.redoes, (change) => HashMap.get(redo, change)),
      (earlier) => actorOf(earlier) === actor && sameTarget(act, earlier)
    )
    // An unknown, unavailable or mismatched Redo marker reads as a fresh decision.
    redo = O.isSome(named)
      ? HashMap.remove(redo, changeOf(named.value))
      : HashMap.filter(redo, (earlier) => actorOf(earlier) !== actor)
    touched(act)
    decisions = HashMap.set(decisions, changeOf(act), act)
  }

  for (const act of inputsOf(facts, through)) {
    if (DraftFact.guards.Stood(act)) {
      if (act.standing === "imported") redo = HashMap.empty()
    } else if (DraftFact.guards.Undone(act)) {
      const group = HashMap.get(groups, act.step)
      if (O.isSome(group)) {
        touched(group.value)
        tookBack(group.value, act.change)
      }
    } else if (DraftFact.guards.Own(act)) {
      const current = HashMap.get(rows, act.row)
      if (act.act === act.holds) {
        const before = O.match(
          O.map(current, (row) => row.state),
          {
            onNone: () => Row.definition.initial,
            onSome: identity
          }
        )
        const state = RowDecided.evolve(
          before,
          RowDecided.Event.make({
            importId,
            organizationId,
            change: act.act,
            by: act.by,
            step: act.step,
            flags: act.flags,
            madeOn: act.madeOn,
            label: act.label
          })
        )
        if (RowState.guards.Decided(state)) rows = HashMap.set(rows, act.row, { state, under: current })
        decided(act)
      } else if (O.isSome(current)) {
        const prior = current.value
        touched(act)
        const taken = HashMap.get(decisions, prior.state.change)
        if (O.isSome(taken)) tookBack(taken.value, act.act)
        const state = StepUndone.evolve(
          prior.state,
          StepUndone.Event.make({
            next: underOf(prior),
            below: belowOf(prior),
            undo: prior.state.change,
            step: act.step,
            by: act.actor
          })
        )
        rows = RowState.guards.Decided(state)
          ? HashMap.set(rows, act.row, {
              state,
              under: prior.state.below === CUT ? O.none() : O.flatMap(prior.under, (row) => row.under)
            })
          : HashMap.remove(rows, act.row)
      }
    } else {
      groups = HashMap.set(groups, act.step, act)
      decided(act)
    }
  }

  return A.filterMap(HashMap.values(decisions), (act) => {
    const change = changeOf(act)
    const undoneAt = O.match(HashMap.get(undone, change), { onNone: () => notUndone, onSome: identity })
    const fields = {
      step: act.step,
      label: act.label,
      change,
      undone: undoneAt !== 0,
      undoneAt,
      redo: HashMap.has(redo, change)
    }
    if (!DraftFact.guards.Own(act)) {
      return Result.succeed(
        DecisionHistory.make({
          by: act.by,
          entry: DecisionStep.cases.Group.make({ ...fields, group: change, inForce: undoneAt === 0 }),
          under: O.none()
        })
      )
    }
    if (O.isNone(readFlags(act.flags))) return Result.failVoid
    const row = O.filter(HashMap.get(rows, act.row), (row) => row.state.change === change)
    return Result.succeed(
      DecisionHistory.make({
        by: act.by,
        entry: DecisionStep.cases.Row.make({ ...fields, row: act.row, flags: act.flags, inForce: O.isSome(row) }),
        under: O.map(row, (history) =>
          UndoLevel.make({ row: act.row, next: underOf(history), below: belowOf(history) })
        )
      })
    )
  })
}
