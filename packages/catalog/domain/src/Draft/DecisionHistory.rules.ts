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

import { GroupPatches } from "../Review/values/GroupPatches.value.ts"
import { GroupRows } from "../Review/values/GroupRows.value.ts"
import { Row } from "../Row/Row.aggregate.ts"
import * as RowState from "../Row/Row.state.ts"
import * as RowDecided from "../Row/events/RowDecided.event.ts"
import * as StepUndone from "../Row/events/StepUndone.event.ts"
import { CutText } from "../values/Below.value.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { letGo, noLevel } from "../values/Level.value.ts"
import { DecisionHistory } from "./values/DecisionHistory.value.ts"
import { DecisionStep } from "./values/DecisionStep.value.ts"
import { DraftFact, changeOf } from "./values/DraftFact.value.ts"
import { UndoLevel } from "./values/UndoLevel.value.ts"

type RowAct = DraftFact.Own
type GroupAct = DraftFact.Group & {
  readonly targets: ReadonlyArray<string>
  readonly redoes: O.Option<number>
}
type Act = RowAct | GroupAct
type HistoryInput = RowAct | GroupAct | DraftFact.Undone | DraftFact.Stood

const actorOf = (act: Act): string => (DraftFact.guards.Own(act) ? act.actor : act.by)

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
  CutText.is(row.state.below)
    ? letGo
    : O.match(row.under, {
        onNone: () => noLevel,
        onSome: (prior) => prior.state.under
      })

const belowOf = (row: RowHistory): string =>
  CutText.is(row.state.below)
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
    const rows = GroupRows.decodeOption(fact.rows)
    if (O.isNone(counted) || O.isNone(rows) || O.isNone(GroupPatches.decodeOption(fact.patch))) return []
    const { redoes } = counted.value
    const targets = A.flatten(rows.value)
    return [{ ...fact, targets, redoes }]
  })
  const byChange = HashMap.fromIterable(A.map(inputs, (act) => [changeOf(act), act] as const))
  return byChange.pipe(HashMap.values, A.sort(Order.mapInput(Order.Number, changeOf)))
})

/**
 * Build the row seals and the person's Redo offers from the same ordered acts.
 *
 * @category getters
 */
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
  const initial = {
    rows: HashMap.empty<string, RowHistory>(),
    groups: HashMap.empty<string, GroupAct>(),
    undone: HashMap.empty<number, number>(),
    redo: HashMap.empty<number, Act>(),
    decisions: HashMap.empty<number, Act>()
  }
  type Replay = typeof initial

  const tookBack: {
    (act: Act, undo: number): (replay: Replay) => Replay
    (replay: Replay, act: Act, undo: number): Replay
  } = dual(3, (replay: Replay, act: Act, undo: number): Replay => {
    const change = changeOf(act)
    return { ...replay, undone: HashMap.set(replay.undone, change, undo), redo: HashMap.set(replay.redo, change, act) }
  })
  const touched: {
    (act: Act): (replay: Replay) => Replay
    (replay: Replay, act: Act): Replay
  } = dual(2, (replay: Replay, act: Act): Replay => {
    const addressed = HashSet.fromIterable(addressedBy(act))
    const redo = HashMap.filter(
      replay.redo,
      (earlier) =>
        actorOf(earlier) === actorOf(act) || !A.some(addressedBy(earlier), (row) => HashSet.has(addressed, row))
    )
    return { ...replay, redo }
  })
  const decided: {
    (act: Act): (replay: Replay) => Replay
    (replay: Replay, act: Act): Replay
  } = dual(2, (replay: Replay, act: Act): Replay => {
    const actor = actorOf(act)
    const named = act.redoes.pipe(
      O.flatMap((change) => HashMap.get(replay.redo, change)),
      O.filter((earlier) => actorOf(earlier) === actor && sameTarget(act, earlier))
    )
    // An unknown, unavailable or mismatched Redo marker reads as a fresh decision.
    const redo = O.isSome(named)
      ? HashMap.remove(replay.redo, changeOf(named.value))
      : HashMap.filter(replay.redo, (earlier) => actorOf(earlier) !== actor)
    return { ...touched({ ...replay, redo }, act), decisions: HashMap.set(replay.decisions, changeOf(act), act) }
  })

  /** A row's own decision replayed: the row decided as the act says, over what it held. */
  const rowDecided = (step: {
    readonly replay: Replay
    readonly act: RowAct
    readonly current: O.Option<RowHistory>
  }): Replay => {
    const { replay, act, current } = step
    const before = current.pipe(
      O.map((row) => row.state),
      O.match({
        onNone: () => Row.definition.initial,
        onSome: identity
      })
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
    const rows = RowState.guards.Decided(state)
      ? HashMap.set(replay.rows, act.row, { state, under: current })
      : replay.rows
    return decided({ ...replay, rows }, act)
  }

  /** A row's own undo replayed: the decision it held taken back, and what was under it put back. */
  const rowUndone = (step: { readonly replay: Replay; readonly act: RowAct; readonly prior: RowHistory }): Replay => {
    const { replay, act, prior } = step
    const invalidated = touched(replay, act)
    const taken = HashMap.get(replay.decisions, prior.state.change)
    const next = O.isSome(taken) ? tookBack(invalidated, taken.value, act.act) : invalidated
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
    const rows = RowState.guards.Decided(state)
      ? HashMap.set(replay.rows, act.row, {
          state,
          under: CutText.is(prior.state.below) ? O.none() : O.flatMap(prior.under, (row) => row.under)
        })
      : HashMap.remove(replay.rows, act.row)
    return { ...next, rows }
  }

  /** A row's own act replayed: a decision when it holds the act, else an undo of what the row holds, if anything. */
  const rowAct = (step: { readonly replay: Replay; readonly act: RowAct }): Replay => {
    const { replay, act } = step
    const current = HashMap.get(replay.rows, act.row)
    if (O.contains(act.holds, act.act)) return rowDecided({ replay, act, current })
    if (O.isNone(current)) return replay
    return rowUndone({ replay, act, prior: current.value })
  }

  const { rows, undone, redo, decisions } = A.reduce(inputsOf(facts, through), initial, (replay, act): Replay => {
    if (DraftFact.guards.Stood(act)) {
      return act.standing === "Imported" ? { ...replay, redo: HashMap.empty() } : replay
    }
    if (DraftFact.guards.Undone(act)) {
      const group = HashMap.get(replay.groups, act.step)
      return O.isSome(group) ? tookBack(touched(replay, group.value), group.value, act.change) : replay
    }
    if (!DraftFact.guards.Own(act)) {
      return decided({ ...replay, groups: HashMap.set(replay.groups, act.step, act) }, act)
    }
    return rowAct({ replay, act })
  })

  return decisions.pipe(
    HashMap.values,
    A.filterMap((act) => {
      const change = changeOf(act)
      const undoneAt = undone.pipe(HashMap.get(change), O.match({ onNone: () => notUndone, onSome: identity }))
      const fields = {
        step: act.step,
        label: act.label,
        notice: act.notice,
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
      if (O.isNone(FlagsText.decodeOption(act.flags))) return Result.failVoid
      const row = rows.pipe(
        HashMap.get(act.row),
        O.filter((row) => row.state.change === change)
      )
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
  )
}
