/**
 * The review region's machine as a pure function, so it can be tested without a browser: what one press of the person
 * does to the decisions (`act`), what it came to (`Outcome`), and how a press is handed on (`partsOf`, `actsOf`).
 * The one thing a reader must not break: a proposal never replaces a decision the person already made.
 *
 * **Details**
 *
 * Collections are Effect's: `HashMap` and `HashSet` for what a step hands on (the decisions, an undo step),
 * `MutableHashMap` and `MutableHashSet` for what one function fills and reads. Identity `ReviewDraft`, as in
 * the review's `ReviewDraft.rules.ts`, which this file was.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as English from "@beep/locale/English"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { RegionControl, regionControls } from "../Region/RegionControls.catalog.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import { $I } from "../internal/identity.ts"
import { appliedGroups } from "./Counts.rules.ts"
import { columnFor, labelValue } from "./DraftWords.rules.ts"
import { waitingGroups } from "./Groups.rules.ts"
import type { Fixable, Recheck } from "./Standing.rules.ts"
import { leaveOut, viewRows } from "./Standing.rules.ts"
import { Act } from "./values/Act.value.ts"
import { ActPart } from "./values/ActPart.value.ts"
import { Action, RevertHow } from "./values/Action.value.ts"
import { isTypedMark } from "./values/CellMark.value.ts"
import type { FixGroup } from "./values/FixGroup.value.ts"
import { Patch } from "./values/Patch.value.ts"
import type { ReviewActionNotice } from "./values/ReviewActionNotice.value.ts"
import { ReviewDecision } from "./values/ReviewDecision.value.ts"
import type { ReviewState } from "./values/ReviewState.value.ts"
import { isLeftOut, kept, putBack } from "./values/RowPlace.value.ts"
import { RowView, openProblem } from "./values/RowView.value.ts"
import type { Step } from "./values/Step.value.ts"
import type { UndoStep } from "./values/UndoStep.value.ts"
import { undoStepsKept } from "./values/UndoStep.value.ts"

const c = RegionControl.cases
const english = English.words.say(regionControls)

export type Outcome = Data.TaggedEnum<{
  readonly Unchanged: { readonly state: ReviewState }
  readonly Travelled: {
    readonly state: ReviewState
    /** The undo or redo with its step description as recorded. */
    readonly notice: RegionControl
    /** The English label used by readers of this outcome outside the region. */
    readonly label: string
    /** The rows whose decision changed. */
    readonly changed: ReadonlyArray<string>
    /** The row to return focus to. */
    readonly focus: O.Option<string>
    /** The step that moved. */
    readonly step: UndoStep
  }
  readonly Acted: {
    readonly state: ReviewState
    /** The action and actual counts or values it changed. */
    readonly notice: ReviewActionNotice
    /** The English label the step records for clients that read it back. */
    readonly label: string
    /** The rows whose decision changed. */
    readonly changed: ReadonlyArray<string>
    /**
     * What the press wrote, in the order it wrote it: each row, what the press did to it and the row's whole decision
     * after it. `actsOf` makes the acts to hand on from it.
     */
    readonly written: ReadonlyArray<Written>
  }
}>
/**
 * Builds and tells apart what a press came to.
 *
 * **Details**
 *
 * What one press came to. `Unchanged`: nothing changed, nothing to announce. `Travelled`: an undo or a redo, with the
 * row to return focus to. `Acted`: a decision, with what it wrote. Made and read in memory only, so a
 * `Data.TaggedEnum` (SF-6); branch with `Outcome.$match`.
 *
 * @category constructors
 */
export const Outcome = Data.taggedEnum<Outcome>()

/**
 * One row a press wrote: what the press did to it, and its whole decision after the press.
 *
 * @category models
 */
export type Written = { readonly row: string; readonly patch: Patch; readonly decision: ReviewDecision }

/**
 * What a press wrote: nothing after an undo, a redo or a press that changed nothing.
 *
 * @category getters
 */
export const writtenOf: (outcome: Outcome) => ReadonlyArray<Written> = Outcome.$match({
  Unchanged: () => A.empty(),
  Travelled: () => A.empty(),
  Acted: ({ written }) => written
})

/**
 * What a press announces: empty when nothing changed.
 *
 * @category getters
 */
export const labelOf: (outcome: Outcome) => string = Outcome.$match({
  Unchanged: () => "",
  Travelled: ({ label }) => label,
  Acted: ({ label }) => label
})

/**
 * The rows whose decision a press changed: none when nothing changed.
 *
 * @category getters
 */
export const changedOf: (outcome: Outcome) => ReadonlyArray<string> = Outcome.$match({
  Unchanged: () => A.empty(),
  Travelled: ({ changed }) => changed,
  Acted: ({ changed }) => changed
})

/**
 * The row to return focus to after an undo or a redo; none after any other press.
 *
 * @category getters
 */
export const focusOf: (outcome: Outcome) => O.Option<string> = Outcome.$match({
  Unchanged: () => O.none(),
  Travelled: ({ focus }) => focus,
  Acted: () => O.none()
})

/** Nothing changed: the state as it was, nothing to announce. */
const unchanged = (state: ReviewState): Outcome => Outcome.Unchanged({ state })

type SwapResult = { readonly decisions: HashMap.HashMap<string, ReviewDecision>; readonly mirror: UndoStep }

/**
 * Takes `step` off one stack and puts its mirror on the other: the rows go back to the decisions `step` holds, and
 * the mirror holds the decisions they had a moment ago, so the opposite press brings them back exactly.
 */
const swap: {
  (step: UndoStep): (decisions: HashMap.HashMap<string, ReviewDecision>) => SwapResult
  (decisions: HashMap.HashMap<string, ReviewDecision>, step: UndoStep): SwapResult
} = dual(2, (decisions: HashMap.HashMap<string, ReviewDecision>, step: UndoStep): SwapResult => {
  const mirror: UndoStep = {
    label: step.label,
    notice: step.notice,
    before: HashMap.map(step.before, (_, rowId) => HashMap.get(decisions, rowId)),
    focus: step.focus
  }
  const next = HashMap.mutate(decisions, (draft) => {
    for (const [rowId, before] of step.before) {
      if (O.isNone(before)) HashMap.remove(draft, rowId)
      else HashMap.set(draft, rowId, before.value)
    }
  })
  return { decisions: next, mirror }
})

/** Which way a step of history goes: back (undo) or forward again (redo). */
const TravelWay = LiteralKit(["Undo", "Redo"]).pipe(
  $I.annotate("TravelWay", { description: "Which way a step of history goes: undo or redo" })
)
type TravelWay = typeof TravelWay.Type

/** An undo or a redo: the last step of one stack taken off and its mirror put on the other. */
const travel: {
  (way: TravelWay): (state: ReviewState) => Outcome
  (state: ReviewState, way: TravelWay): Outcome
} = dual(2, (state: ReviewState, way: TravelWay): Outcome => {
  const from = TravelWay.match(way, { Undo: () => state.undo, Redo: () => state.redo })
  return O.match(A.last(from), {
    onNone: () => unchanged(state),
    onSome: (step) => {
      const { decisions, mirror } = swap(state.decisions, step)
      const notice = TravelWay.match(way, {
        Undo: () => c.ActionUndone.make({ step: step.label }),
        Redo: () => c.ActionRedone.make({ step: step.label })
      })
      return Outcome.Travelled({
        state: TravelWay.match(way, {
          Undo: (): ReviewState => ({ decisions, undo: A.dropRight(state.undo, 1), redo: [...state.redo, mirror] }),
          Redo: (): ReviewState => ({ decisions, undo: [...state.undo, mirror], redo: A.dropRight(state.redo, 1) })
        }),
        notice,
        label: english(notice),
        changed: [...HashMap.keys(step.before)],
        focus: step.focus,
        step
      })
    }
  })
})

const without: {
  (item: string): (list: ReadonlyArray<string>) => ReadonlyArray<string>
  (list: ReadonlyArray<string>, item: string): ReadonlyArray<string>
} = dual(2, (list: ReadonlyArray<string>, item: string): ReadonlyArray<string> =>
  A.filter(list, (entry) => entry !== item)
)

/**
 * How many of a row's rivals its keep leaves out: the ones on screen that are not left out already and that nobody
 * kept or typed a value on. These are the rows `build` then shows as left out for the kept row.
 */
const rivalsLeftOut: {
  (d: Pick<Deciding, "decisionOf" | "viewOf">): (rivals: ReadonlyArray<string>) => number
  (rivals: ReadonlyArray<string>, d: Pick<Deciding, "decisionOf" | "viewOf">): number
} = dual(
  2,
  (rivals: ReadonlyArray<string>, d: Pick<Deciding, "decisionOf" | "viewOf">): number =>
    A.filter(
      rivals,
      (rival) =>
        !ReviewDecision.protectsRival(d.decisionOf(rival)) &&
        O.exists(d.viewOf(rival), (view) => !RowView.isAnyOf(["Out", "Stored"])(view))
    ).length
)

/** What one decision being taken has to hand: the rows as they stand, and the decisions it writes. */
interface Deciding {
  readonly views: ReadonlyArray<RowView>
  readonly viewOf: (rowId: string) => O.Option<RowView>
  readonly decisionOf: (rowId: string) => O.Option<ReviewDecision>
  readonly has: (rowId: string) => boolean
  /** Writes one row: its decision after the press, and what the press did to it. */
  readonly set: {
    (decision: ReviewDecision, patch: Patch): (rowId: string) => void
    (rowId: string, decision: ReviewDecision, patch: Patch): void
  }
  readonly written: () => number
  /** Accepting a fix: an undone rule fix goes back into force, a proposal is marked accepted. */
  readonly accept: (view: RowView) => void
}

type ActInput = {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly rows: ReadonlyArray<ReviewRow>
  readonly state: ReviewState
  readonly action: Action
  readonly recheck: O.Option<Recheck>
  readonly fixable: Fixable
  readonly rejects: boolean
}

/**
 * One decision taken: `write` sets the rows it changes and returns the notice; the rows' old decisions become the undo
 * step, focused on `focus` or else the first row changed.
 */
const decide: {
  (focus: O.Option<string>, write: (deciding: Deciding) => O.Option<ReviewActionNotice>): (input: ActInput) => Outcome
  (input: ActInput, focus: O.Option<string>, write: (deciding: Deciding) => O.Option<ReviewActionNotice>): Outcome
} = dual(
  3,
  (input: ActInput, focus: O.Option<string>, write: (deciding: Deciding) => O.Option<ReviewActionNotice>): Outcome => {
    const { state } = input
    const views = viewRows({
      columns: input.columns,
      rows: input.rows,
      state,
      recheck: input.recheck,
      fixable: input.fixable,
      rejects: input.rejects
    })
    const byId = MutableHashMap.fromIterable(A.map(views, (view) => [view.row.id, view] as const))
    const decisionOf = (rowId: string): O.Option<ReviewDecision> => HashMap.get(state.decisions, rowId)
    // What the press did to each row it wrote, and the rows in the order it first wrote them.
    const next = MutableHashMap.empty<string, Written>()
    const set: Deciding["set"] = dual(3, (rowId: string, decision: ReviewDecision, patch: Patch): void => {
      MutableHashMap.set(next, rowId, { row: rowId, decision, patch })
    })
    const accept = (view: RowView): void => {
      if (!RowView.guards.Needs(view)) return
      const proposed = Problem.fixOf(view.problem)
      if (O.isNone(proposed)) return
      const fix = proposed.value
      const decision = decisionOf(view.row.id)
      const wasApplied = A.some(view.row.applied, (applied) => applied.column === fix.column)
      set(
        view.row.id,
        O.match(decision, {
          onNone: () => ReviewDecision.make({ accepted: [fix.column] }),
          onSome: (decision) =>
            wasApplied
              ? ReviewDecision.make({
                  ...decision,
                  reverted: without(decision.reverted, fix.column),
                  accepted: [...without(decision.accepted, fix.column), fix.column]
                })
              : ReviewDecision.make({ ...decision, accepted: [...without(decision.accepted, fix.column), fix.column] })
        }),
        Patch.cases.Accept.make({ kind: "Accept", column: fix.column, lift: wasApplied })
      )
    }
    const notice = write({
      views,
      viewOf: (rowId) => MutableHashMap.get(byId, rowId),
      decisionOf,
      has: (rowId) => MutableHashMap.has(byId, rowId),
      set,
      written: () => MutableHashMap.size(next),
      accept
    })
    if (MutableHashMap.isEmpty(next) || O.isNone(notice)) return unchanged(state)
    const label = english(notice.value)
    const changes = next.pipe(MutableHashMap.values, A.fromIterable)
    const decisions = HashMap.setMany(
      state.decisions,
      A.map(changes, (change) => [change.row, change.decision] as const)
    )
    const before = HashMap.fromIterable(A.map(changes, ({ row }) => [row, decisionOf(row)] as const))
    const step: UndoStep = {
      label,
      notice,
      before,
      focus: O.orElse(focus, () => O.map(A.head(changes), (change) => change.row))
    }
    // A new decision starts a new future: what was taken back can no longer be redone. History keeps the newest 200
    // steps, as saved progress does, so saving never stops (Benjamin, 2026-12-01).
    return Outcome.Acted({
      state: { decisions, undo: A.takeRight([...state.undo, step], undoStepsKept), redo: [] },
      notice: notice.value,
      label,
      changed: A.map(changes, (change) => change.row),
      written: changes
    })
  }
)

/** A fix's column taken out of force on one decision: no longer accepted, and undone. */
const reverting: {
  (column: string): (decision: O.Option<ReviewDecision>) => ReviewDecision
  (decision: O.Option<ReviewDecision>, column: string): ReviewDecision
} = dual(2, (decision: O.Option<ReviewDecision>, column: string): ReviewDecision =>
  O.match(decision, {
    onNone: () => ReviewDecision.make({ reverted: [column] }),
    onSome: (decision) =>
      ReviewDecision.make({
        ...decision,
        reverted: [...without(decision.reverted, column), column],
        accepted: without(decision.accepted, column)
      })
  })
)

const leaving = (): Patch => Patch.cases.LeaveOut.make({ kind: "LeaveOut" })
const keeping = (): Patch => Patch.cases.Keep.make({ kind: "Keep" })

const groupById = (id: string) => (groups: ReadonlyArray<FixGroup>) => A.findFirst(groups, (group) => group.id === id)

/**
 * Applies one action. Unknown rows and rows the action does not fit are skipped, never guessed at.
 *
 * @category getters
 */
export function act(input: ActInput): Outcome {
  const { state } = input
  return Action.match(input.action, {
    Undo: () => travel(state, TravelWay.Enum.Undo),
    Redo: () => travel(state, TravelWay.Enum.Redo),
    Accept: ({ rowIds }) =>
      decide(input, O.none(), (d) => {
        for (const rowId of rowIds) {
          O.map(d.viewOf(rowId), d.accept)
        }
        return O.some(c.ActionAccepted.make({ count: d.written() }))
      }),
    AcceptGroup: ({ groupId, except }) =>
      decide(input, O.none(), (d) => {
        const group = groupById(groupId)(waitingGroups({ kind: O.none(), views: d.views }))
        if (O.isNone(group)) return O.none()
        for (const rowId of group.value.rowIds) {
          if (A.contains(except, rowId)) continue
          O.map(d.viewOf(rowId), d.accept)
        }
        return O.some(c.ActionAccepted.make({ count: d.written() }))
      }),
    Keep: ({ rowId }) =>
      decide(input, O.some(rowId), (d) => {
        const foundView = O.filter(d.viewOf(rowId), RowView.guards.Needs)
        if (O.isNone(foundView)) return O.none()
        const view = foundView.value
        const rivals = view.problem.rivals
        if (O.isNone(rivals)) return O.none()
        d.set(
          rowId,
          O.match(d.decisionOf(rowId), {
            onNone: () => ReviewDecision.make({ place: kept }),
            onSome: (decision) => ReviewDecision.make({ ...decision, place: kept })
          }),
          keeping()
        )
        // Nothing is written on a rival: the rule leaves out each one nobody decided, and the count says how many.
        const left = rivalsLeftOut(rivals.value, d)
        return O.some(c.ActionKept.make({ count: left }))
      }),
    ChooseGroup: ({ groupId, value, except }) =>
      decide(input, O.none(), (d) => {
        const foundGroup = groupById(groupId)(waitingGroups({ kind: O.none(), views: d.views }))
        if (O.isNone(foundGroup)) return O.none()
        const group = foundGroup.value
        for (const rowId of group.rowIds) {
          if (A.contains(except, rowId)) continue
          const foundView = d.viewOf(rowId)
          if (O.isNone(foundView)) continue
          const view = foundView.value
          // Each row's own proposal: under a `label` the rows of one group end in different values.
          const proposed = O.flatMap(openProblem(view), Problem.fixOf)
          if (O.exists(proposed, (fix) => value === fix.to)) d.accept(view)
          else {
            const decision = d.decisionOf(rowId)
            const column = O.match(proposed, { onNone: () => group.column, onSome: (fix) => columnFor(fix, value) })
            d.set(
              rowId,
              O.match(decision, {
                onNone: () => ReviewDecision.make({ edits: { [column]: value } }),
                onSome: (decision) =>
                  ReviewDecision.make({ ...decision, edits: { ...decision.edits, [column]: value } })
              }),
              Patch.cases.Edit.make({ kind: "Edit", column, value })
            )
          }
        }
        return O.some(c.ActionSet.make({ count: d.written(), value: labelValue(value) }))
      }),
    LeaveOut: ({ rowIds }) =>
      decide(input, O.none(), (d) => {
        for (const rowId of rowIds) {
          const foundView = d.viewOf(rowId)
          if (O.isNone(foundView)) continue
          const view = foundView.value
          // A row already in the system, or one nothing here can fix, is not imported whatever the person does:
          // there is nothing to leave out.
          if (RowView.isAnyOf(["Out", "Stored", "Cannot"])(view)) continue
          d.set(rowId, leaveOut(d.decisionOf(rowId)), leaving())
        }
        return O.some(c.ActionLeftOut.make({ count: d.written() }))
      }),
    PutBack: ({ rowId }) =>
      decide(input, O.some(rowId), (d) => {
        const decision = d.decisionOf(rowId)
        if (O.isNone(decision) || !isLeftOut(decision.value.place)) return O.none()
        d.set(
          rowId,
          ReviewDecision.make({ ...decision.value, place: putBack(decision.value.place) }),
          Patch.cases.PutBack.make({ kind: "PutBack" })
        )
        return O.some(c.ActionPutBack.make({}))
      }),
    Edit: ({ rowId, column, value }) =>
      decide(input, O.some(rowId), (d) => {
        const foundView = d.viewOf(rowId)
        if (O.isNone(foundView) || RowView.isAnyOf(["Stored", "Cannot"])(foundView.value)) return O.none()
        const decision = d.decisionOf(rowId)
        d.set(
          rowId,
          O.match(decision, {
            onNone: () => ReviewDecision.make({ edits: { [column]: value } }),
            onSome: (decision) => ReviewDecision.make({ ...decision, edits: { ...decision.edits, [column]: value } })
          }),
          Patch.cases.Edit.make({ kind: "Edit", column, value })
        )
        return O.some(c.ActionChanged.make({}))
      }),
    Revert: ({ rowId, column, how }) =>
      decide(input, O.some(rowId), (d) => {
        const view = d.viewOf(rowId)
        const mark = O.flatMap(view, (view) => R.get(view.marks, column))
        // Only a fix that is in force or waiting, and not a value the person typed themselves.
        if (O.isNone(view) || O.isNone(mark) || isTypedMark(mark.value) || RowView.guards.Stored(view.value))
          return O.none()
        d.set(rowId, reverting(d.decisionOf(rowId), column), Patch.cases.Revert.make({ kind: "Revert", column }))
        return O.some(
          RevertHow.match(how, {
            Undo: () => c.ActionFixUndone.make({}),
            Reject: () => c.ActionProposalRejected.make({})
          })
        )
      }),
    RevertGroup: ({ groupId }) =>
      decide(input, O.none(), (d) => {
        const foundGroup = groupById(groupId)(appliedGroups(d.views))
        if (O.isNone(foundGroup)) return O.none()
        const group = foundGroup.value
        for (const rowId of group.rowIds) {
          d.set(
            rowId,
            reverting(d.decisionOf(rowId), group.column),
            Patch.cases.Revert.make({ kind: "Revert", column: group.column })
          )
        }
        return O.some(c.ActionFixesUndone.make({ count: d.written() }))
      })
  })
}

// ---------------------------------------------------------------------------------------------------------------
// One press, as it is handed on
// ---------------------------------------------------------------------------------------------------------------

/**
 * Whether a press is handed on as one act on a group of rows: the group presses always; an accept and a leave-out
 * when they wrote more than one row. Every other press is one row's decision, a keep too, which writes the kept row
 * alone; undo and redo are neither.
 *
 * @category predicates
 */
export const isGroupAct: {
  /**
   * Data-last: compare the press with the number of rows written.
   *
   * **Example** (Keeping a single row)
   *
   * ```ts
   * import { isGroupAct } from "@inventory/review/Draft/Act.rules"
   *
   * isGroupAct(1)({ type: "Keep", rowId: "a" })
   * // => false
   * ```
   */
  (rows: number): (action: Action) => boolean
  /**
   * Data-first: classify the press and its row count together.
   *
   * **Example** (Leaving two rows out together)
   *
   * ```ts
   * import { isGroupAct } from "@inventory/review/Draft/Act.rules"
   *
   * isGroupAct({ type: "LeaveOut", rowIds: ["a", "b"] }, 2)
   * // => true
   * ```
   */
  (action: Action, rows: number): boolean
} = dual(2, (action: Action, rows: number): boolean =>
  Action.match(action, {
    AcceptGroup: () => true,
    ChooseGroup: () => true,
    RevertGroup: () => true,
    Accept: () => rows > 1,
    LeaveOut: () => rows > 1,
    Keep: () => false,
    PutBack: () => false,
    Edit: () => false,
    Revert: () => false,
    Undo: () => false,
    Redo: () => false
  })
)

/**
 * The rows a press wrote, split by the exact patch each got, in the order the press first wrote each patch. A group
 * read back through its parts equals what `act` wrote only when the split is exact: two rows share a part only when
 * the press did the very same thing to both.
 *
 * @category getters
 */
export const partsOf = (written: ReadonlyArray<Pick<Written, "row" | "patch">>): ReadonlyArray<ActPart> => {
  const samePatch = S.toEquivalence(Patch)
  // The distinct patches in the order the press first wrote each: few, however many rows the press wrote.
  const patches = A.dedupeWith(
    A.map(written, (one) => one.patch),
    samePatch
  )
  // Checked: each patch was first written to some row, so every part has a row, as `ActPart` asks.
  return A.map(patches, (patch) =>
    ActPart.make({
      patch,
      rows: A.map(
        A.filter(written, (one) => samePatch(one.patch, patch)),
        (one) => one.row
      )
    })
  )
}

/**
 * The acts one press hands on, under the step made for it: one `group` act for a press on a group of rows, one `row`
 * act with the row's whole decision for a press on one row, and none for a press that changed nothing, an undo or a
 * redo.
 *
 * **Details**
 *
 * A row act carries the step, row, decision and label. A press that leaves the review unchanged has no act to save.
 *
 * @category getters
 */
export const actsOf = (input: {
  readonly action: Action
  readonly outcome: Outcome
  readonly step: Step
}): ReadonlyArray<Act> => {
  const written = writtenOf(input.outcome)
  const label = labelOf(input.outcome)
  const notice = Outcome.$is("Acted")(input.outcome) ? O.some(input.outcome.notice) : O.none<ReviewActionNotice>()
  if (isGroupAct(input.action, written.length))
    return A.isReadonlyArrayNonEmpty(written)
      ? [Act.group({ step: input.step, parts: partsOf(written), label, notice })]
      : []
  return A.map(written, (one) =>
    Act.cases.Row.make({ type: "Row", step: input.step, row: one.row, decision: one.decision, label, notice })
  )
}
