/**
 * How a row stands after the person's decisions: its cells, its marks, the problem still open, and where its rivals
 * leave it. The one thing a reader must not break: a proposal never replaces a decision the person already made.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import type { ProblemAnswer } from "../Region/values/ProblemAnswer.value.ts"
import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import { RowStanding } from "../Region/values/RowStanding.value.ts"
import { $I } from "../internal/identity.ts"
import type { CellMark } from "./values/CellMark.value.ts"
import { appliedMark, proposalMark, typedMark } from "./values/CellMark.value.ts"
import type { Decided } from "./values/Decided.value.ts"
import { ReviewDecision } from "./values/ReviewDecision.value.ts"
import type { ReviewState } from "./values/ReviewState.value.ts"
import { isKept, isLeftOut, leftOut, remembersKeep } from "./values/RowPlace.value.ts"
import type { RowView } from "./values/RowView.value.ts"
import { originText, totalCells } from "./values/TotalCells.value.ts"

/** True when the person left the row out. */
const leftOutRow = (decision: O.Option<ReviewDecision>): boolean =>
  O.isSome(decision) && isLeftOut(decision.value.place)

/** The decision with the row left out, remembering whether it had been kept. */
export const leaveOut = (decision: O.Option<ReviewDecision>): ReviewDecision =>
  O.match(decision, {
    onNone: () => ReviewDecision.make({ place: leftOut(false) }),
    onSome: (decision) => ReviewDecision.make({ ...decision, place: leftOut(remembersKeep(decision.place)) })
  })

export type Recheck = (input: {
  readonly row: ReviewRow
  readonly cells: Readonly<Record<string, string>>
}) => O.Option<Problem>

/** Whether a problem kind can be settled on this screen, from the caller's kinds (`ProblemKind.fixable`). */
export type Fixable = (kind: string) => boolean

const allFixable: Fixable = () => true

/** The kinds nothing on this screen can settle, as a test on a kind's id. */
export const fixableBy = (kinds: ReadonlyArray<ProblemKind>): Fixable => {
  const not = A.map(
    A.filter(kinds, (kind) => kind.fixable === false),
    (kind) => kind.id
  )
  return A.isReadonlyArrayEmpty(not) ? allFixable : (kind) => !A.contains(not, kind)
}

// ---------------------------------------------------------------------------------------------------------------
// How a row stands
// ---------------------------------------------------------------------------------------------------------------

const untouched = new WeakMap<
  ReviewRow,
  { readonly columns: ReadonlyArray<ReviewColumn>; readonly fixable: Fixable; readonly view: RowView }
>()

/** A row nobody has decided on: the rules' applied fixes are in force and its problem, if any, is open. */
const viewUntouched: {
  (fixable: Fixable, columns: ReadonlyArray<ReviewColumn>): (row: ReviewRow) => RowView
  (row: ReviewRow, fixable: Fixable, columns: ReadonlyArray<ReviewColumn>): RowView
} = dual(3, (row: ReviewRow, fixable: Fixable, columns: ReadonlyArray<ReviewColumn>): RowView =>
  O.match(
    O.filter(O.fromUndefinedOr(untouched.get(row)), (known) => known.fixable === fixable && known.columns === columns),
    {
      onSome: (known) => known.view,
      onNone: () => {
        const view = build(row, O.none(), undecidedRivals, O.none(), fixable, false, columns)
        untouched.set(row, { columns, fixable, view })
        return view
      }
    }
  )
)

/** What a row with no decision has accepted, undone and typed: nothing, the same two objects for every such row. */
const noColumns: ReadonlyArray<string> = []
const noEdits: Readonly<Record<string, string>> = {}

const Standing = LiteralKit(["Gone", "Kept", "Decided", "Undecided"]).pipe(
  $I.annotate("Standing", { description: "Whether a rival still contends for the same key" })
)
type Standing = typeof Standing.Type

/** The rivals of a row as `build` reads them: where each stands, and how a sentence names it. */
type Rivals = {
  readonly standing: {
    (column: O.Option<string>): (rowId: string) => Standing
    (rowId: string, column: O.Option<string>): Standing
  }
  readonly name: (rowId: string) => string
  /**
   * The kept row that names this row among its rivals, for a row whose own displayed problem names no rival (it
   * shows another problem first): the keep leaves it out all the same.
   */
  readonly keeperOf: (rowId: string) => O.Option<string>
  /**
   * Whether a row is left out for this kept row now. A kept row reads "Kept" only while one is (Benjamin,
   * 2026-11-29: "Reads Ready instead"): once every rival has its own value or was left out by the person, the keep
   * leaves nothing out and the row is ready like any other.
   */
  readonly keeps: (rowId: string) => boolean
}

/** No rival has a decision: every one is undecided, and none is ever named. */
const undecidedRivals: Rivals = {
  standing: dual(2, (_rowId: string, _column: O.Option<string>): Standing => Standing.Enum.Undecided),
  name: identity,
  keeperOf: () => O.none(),
  keeps: () => false
}

/**
 * Why a row is left out when another row with its key was kept (Benjamin, 2026-11-29: "Reason names the kept row").
 * The caller's own sentence (`ReviewRow.leftOut`) is said in its place where the caller gives one.
 *
 * @example leftOutForKept("4") // "Row 4 was kept, so this row is left out."
 */
export const leftOutForKept = (kept: string): string => `Row ${kept} was kept, so this row is left out.`

const build: {
  (
    decision: O.Option<ReviewDecision>,
    rivals: Rivals,
    recheck: O.Option<Recheck>,
    fixable: Fixable,
    rejects: boolean,
    columns: ReadonlyArray<ReviewColumn>
  ): (row: ReviewRow) => RowView
  (
    row: ReviewRow,
    decision: O.Option<ReviewDecision>,
    rivals: Rivals,
    recheck: O.Option<Recheck>,
    fixable: Fixable,
    rejects: boolean,
    columns: ReadonlyArray<ReviewColumn>
  ): RowView
} = dual(
  7,
  (
    row: ReviewRow,
    decision: O.Option<ReviewDecision>,
    rivals: Rivals,
    recheck: O.Option<Recheck>,
    fixable: Fixable,
    rejects: boolean,
    columns: ReadonlyArray<ReviewColumn>
  ): RowView => {
    const original = totalCells(columns, row.cells)
    if (ReviewRow.isStored(row))
      return { row, status: "Stored", cells: original, original, written: row.cells, marks: {} }
    type Written = { readonly column: string; readonly mark: CellMark; readonly value: string }
    const reverted = O.isSome(decision) ? decision.value.reverted : noColumns
    // Where a fix the person undid or rejected stays rejected, the file's value stands and the row waits.
    const gone = (fix: O.Option<Fix>): boolean => rejects && O.exists(fix, (fix) => A.contains(reverted, fix.column))
    const settled = (problem: Problem): Problem =>
      gone(Problem.fixOf(problem)) ? Problem.withoutFix(problem) : problem
    const initial = O.map(ReviewRow.problemOf(row), settled)
    const accepted = O.isSome(decision) ? decision.value.accepted : noColumns
    const edits = O.isSome(decision) ? decision.value.edits : noEdits
    const appliedByColumn = R.fromEntries(
      Iterable.filterMap(row.applied, (fix) => {
        if (A.contains(reverted, fix.column)) return Result.failVoid
        const took = A.contains(accepted, fix.column)
        const mark = appliedMark(fix, originText(original, fix.column), took)
        return Result.succeed([fix.column, { took, column: fix.column, mark, value: fix.to }] as const)
      })
    )
    const applied = R.values(appliedByColumn)
    const revertedProblems = A.filterMap(row.applied, (fix) =>
      A.contains(reverted, fix.column)
        ? Result.succeed(
            Problem.make({
              kind: fix.kind,
              answer: rejects
                ? ({ kind: "Type", column: fix.column } satisfies ProblemAnswer)
                : ({ kind: "Fix", fix, column: O.some(fix.column) } satisfies ProblemAnswer),
              reason: fix.reason
            })
          )
        : Result.failVoid
    )
    const open = A.appendAll(O.toArray(initial), revertedProblems)

    type Questions = {
      readonly problem: O.Option<Problem>
      readonly keeper: O.Option<string>
      readonly rival: O.Option<Problem>
    }
    const own = ReviewDecision.protectsRival(decision)
    const first: Questions = { problem: O.none(), keeper: O.none(), rival: O.none() }
    const settleRivals = (input: {
      readonly state: Questions
      readonly candidate: Problem
      readonly named: ReadonlyArray<string>
      readonly column: O.Option<string>
    }): Questions => {
      const { state, candidate, named, column } = input
      const standings = A.map(named, (rival) => [rival, rivals.standing(rival, column)] as const)
      const keptRival = A.findFirst(standings, ([, standing]) => Standing.is.Kept(standing))
      // A caller-supplied leave-out names the kept row even when its standing is unknown here.
      const keptFor = O.orElse(
        O.map(keptRival, ([id]) => id),
        () => O.flatMap(ReviewRow.leftOutOf(row), () => A.head(named))
      )
      if (!own && O.isSome(keptFor)) {
        const id = keptFor.value
        return {
          ...state,
          keeper: O.orElse(state.keeper, () => O.some(id)),
          rival: O.orElse(state.rival, () => O.some(Problem.withRivals(Problem.withoutFix(candidate), [id])))
        }
      }
      // Once a row is kept, only a rival kept or decided on purpose still contends.
      const kept = O.isSome(keptRival) || O.exists(decision, (decision) => remembersKeep(decision.place))
      const contending = A.map(
        A.filter(
          standings,
          ([, standing]) => !(Standing.is.Gone(standing) || (kept && Standing.is.Undecided(standing)))
        ),
        ([id]) => id
      )
      if (A.isReadonlyArrayEmpty(contending) || O.isSome(state.problem)) return state
      return {
        ...state,
        problem: O.some(contending.length === named.length ? candidate : Problem.withRivals(candidate, contending))
      }
    }
    const [questions, answered] = A.mapAccum(
      open,
      first,
      (state, candidate): readonly [Questions, O.Option<Written>] => {
        const column = Problem.columnOf(candidate)
        if (O.exists(column, (column) => R.has(edits, column))) return [state, O.none()]
        const candidateFix = Problem.fixOf(candidate)
        if (O.isSome(candidateFix) && A.contains(accepted, candidateFix.value.column)) {
          const fix = candidateFix.value
          return [
            state,
            O.some({
              column: fix.column,
              mark: appliedMark(fix, originText(original, fix.column), true),
              value: fix.to
            })
          ]
        }
        const next = O.match(candidate.rivals, {
          onNone: () => ({ ...state, problem: O.orElse(state.problem, () => O.some(candidate)) }),
          onSome: (named) => settleRivals({ state, candidate, named, column })
        })
        return [next, O.none()]
      }
    )
    // A kept row can name this one even when the problem shown here names no rival.
    const keeper = own ? questions.keeper : O.orElse(questions.keeper, () => rivals.keeperOf(row.id))
    const edited = A.map(R.toEntries(edits), ([column, value]): Written => ({
      column,
      mark: typedMark(originText(original, column), value),
      value
    }))
    const typed = A.isReadonlyArrayNonEmpty(edited)
    const taken = A.getSomes(answered)
    const took = A.isReadonlyArrayNonEmpty(taken) || A.some(applied, (fix) => fix.took)
    const auto = A.some(applied, (fix) => !fix.took)
    const writes = [...applied, ...taken, ...edited]
    // An untouched row reuses the source record. Record construction also keeps a written `__proto__` as an own key.
    const cells = A.isReadonlyArrayEmpty(writes)
      ? row.cells
      : { ...row.cells, ...R.fromEntries(A.map(writes, ({ column, value }) => [column, value] as const)) }
    // The caller's rules see typed values on the second pass. A copy's problem remains when those rules find nothing.
    const rechecked =
      typed && O.isSome(recheck)
        ? O.orElse(recheck.value({ row, cells }), () =>
            O.filter(questions.problem, (problem) => O.isSome(problem.rivals))
          )
        : questions.problem
    const problem = O.map(rechecked, settled)

    const complete = auto || took || typed ? totalCells(columns, cells) : original
    const proposal = leftOutRow(decision) ? O.none() : O.flatMap(problem, Problem.fixOf)
    const marks = R.fromEntries(
      A.appendAll(
        A.map(writes, ({ column, mark }) => [column, mark] as const),
        O.toArray(O.map(proposal, (fix) => [fix.column, proposalMark(fix, originText(complete, fix.column))] as const))
      )
    )

    // Left out by the caller's rule, or by this one: the sentence that says why, naming the kept row.
    const supplied = ReviewRow.leftOutOf(row)
    const keptBy = leftOutRow(decision) || O.isSome(supplied) ? O.none() : O.map(keeper, rivals.name)
    const ruled = leftOutRow(decision) ? O.none() : O.orElse(supplied, () => O.map(keptBy, leftOutForKept))
    const common = { row, cells: complete, original, written: cells, marks }
    if (leftOutRow(decision) || O.isSome(ruled))
      // What a row left out by a keep still offers. It is not asked and not counted.
      return {
        ...common,
        status: "Out",
        problem,
        keptBy,
        leftOut: ruled,
        rival: O.flatMap(ruled, () => questions.rival)
      }
    if (O.isSome(problem)) {
      // A problem nothing here can settle is counted apart from the ones the person can decide.
      if (!fixable(problem.value.kind)) return { ...common, status: "Cannot", problem: problem.value }
      const blocked = O.match(
        RowStanding.matchOrElse(row.standing, { Problem: (standing) => standing.blocked }, () => O.none()),
        { onNone: () => O.contains(problem.value.tone, "Blocker"), onSome: identity }
      )
      return { ...common, status: "Needs", problem: problem.value, blocked }
    }
    const decided: O.Option<Decided> = typed
      ? O.some("Edited")
      : O.isSome(decision) && remembersKeep(decision.value.place) && rivals.keeps(row.id)
        ? O.some("Kept")
        : took
          ? O.some("Accepted")
          : auto
            ? O.some("Auto")
            : O.none()
    return { ...common, status: "Ready", decided }
  }
)

/** Every row as it stands now, in file order. Rows without a decision reuse one cached answer. */
export function viewRows(input: {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly rows: ReadonlyArray<ReviewRow>
  readonly state: ReviewState
  readonly recheck: O.Option<Recheck>
  /** The caller's kinds: a row whose problem is of a kind marked `fixable: false` is `cannot`, not `needs`. */
  readonly fixable: Fixable
  /**
   * A fix whose column is in `ReviewDecision.reverted` is rejected, not offered again: the file's value stands and the
   * row waits for the person. Without it (rule fixes held back as proposals) a reverted fix is a proposal to take.
   */
  readonly rejects: boolean
}): ReadonlyArray<RowView> {
  const fixable = input.fixable
  const decisions = input.state.decisions
  const none = HashMap.isEmpty(decisions)
  // Read once into a record, then looked up per row: at 50,000 rows a HashMap lookup per row (twice per decision
  // press, once in `act` and once for the screen) made a press measurably slower. Row ids are the region's own. Each
  // decision is wrapped once here, so a row with none is the one shared `none` and no row allocates on its lookup.
  const byRow: Readonly<Record<string, O.Option<ReviewDecision>>> = R.fromEntries(
    HashMap.map(decisions, (decision) => O.some(decision))
  )
  // Missing decisions remain None; existing wrapped decisions are reused without copying.
  Object.setPrototypeOf(byRow, null)
  const noDecision = O.none<ReviewDecision>()
  const decisionOf = (rowId: string): O.Option<ReviewDecision> => O.flatten(O.fromUndefinedOr(byRow[rowId]))
  // A copy is gone once it is left out, or once the person typed a new value into the cell they shared. Named only
  // when a row is left out for it, so the rows are indexed by id the first time one is.
  let byId: O.Option<MutableHashMap.MutableHashMap<string, ReviewRow>> = O.none()
  const indexed = (): MutableHashMap.MutableHashMap<string, ReviewRow> => {
    const index = O.match(byId, {
      onNone: () => MutableHashMap.fromIterable(A.map(input.rows, (row) => [row.id, row] as const)),
      onSome: (index) => index
    })
    byId = O.some(index)
    return index
  }
  // Each rival a kept row names, with the row kept over it: read from the kept rows' own problems, so a rival whose
  // displayed problem names nobody is still found. Empty, and no row indexed, while nothing is kept.
  const standing: Rivals["standing"] = dual(2, (rowId: string, column: O.Option<string>): Standing => {
    const decision = decisionOf(rowId)
    if (O.isNone(decision)) return Standing.Enum.Undecided
    if (isLeftOut(decision.value.place)) return Standing.Enum.Gone
    if (O.exists(column, (column) => R.has(decision.value.edits, column))) return Standing.Enum.Gone
    return isKept(decision.value.place)
      ? Standing.Enum.Kept
      : ReviewDecision.protectsRival(decision)
        ? Standing.Enum.Decided
        : Standing.Enum.Undecided
  })
  const kept = Iterable.reduce(
    decisions,
    { any: false, over: HashMap.empty<string, string>(), keeping: HashSet.empty<string>() },
    (found, [rowId, decision]) => {
      if (!isKept(decision.place)) return found
      const problem = O.flatMap(MutableHashMap.get(indexed(), rowId), ReviewRow.problemOf)
      const active = found.any ? found : { ...found, any: true }
      if (O.isNone(problem) || O.isNone(problem.value.rivals)) return active
      const column = Problem.columnOf(problem.value)
      if (O.exists(column, (column) => R.has(decision.edits, column))) return active
      return A.reduce(problem.value.rivals.value, active, (kept, rival) => ({
        ...kept,
        over: HashMap.has(kept.over, rival) ? kept.over : HashMap.set(kept.over, rival, rowId),
        keeping: Standing.is.Undecided(standing(rival, column)) ? HashSet.add(kept.keeping, rowId) : kept.keeping
      }))
    }
  )
  // The caller's reason names the kept row first, even when the row's own displayed problem names nobody.
  const keeping = kept.any
    ? A.reduce(input.rows, kept.keeping, (keeping, row) => {
        if (!RowStanding.guards.LeftOut(row.standing)) return keeping
        const keeper = O.flatMap(
          O.flatMap(row.standing.problem, (problem) => problem.rivals),
          A.head
        )
        return O.match(keeper, { onNone: () => keeping, onSome: (id) => HashSet.add(keeping, id) })
      })
    : kept.keeping
  const rivals: Rivals = {
    keeperOf: (rowId) => HashMap.get(kept.over, rowId),
    standing,
    keeps: (rowId) => HashSet.has(keeping, rowId),
    name: (rowId) => O.match(MutableHashMap.get(indexed(), rowId), { onNone: () => rowId, onSome: ReviewRow.nameOf })
  }
  return A.map(input.rows, (row) => {
    const decision = none ? noDecision : decisionOf(row.id)
    if (
      O.isNone(decision) &&
      (none ||
        (!O.exists(ReviewRow.problemOf(row), (problem) => O.isSome(problem.rivals)) && !HashMap.has(kept.over, row.id)))
    ) {
      return viewUntouched(row, fixable, input.columns)
    }
    return build(row, decision, rivals, input.recheck, fixable, input.rejects === true, input.columns)
  })
}
