/**
 * How a row stands after the person's decisions: its cells, its marks, the problem still open, and where its rivals
 * leave it. The one thing a reader must not break: a proposal never replaces a decision the person already made.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"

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
import type { TotalCells } from "./values/TotalCells.value.ts"
import { originText, totalCells } from "./values/TotalCells.value.ts"

/** True when the person left the row out. */
const leftOutRow = (decision: O.Option<ReviewDecision>): boolean =>
  O.isSome(decision) && isLeftOut(decision.value.place)

/**
 * The decision with the row left out, remembering whether it had been kept.
 *
 * @category combinators
 */
export const leaveOut = (decision: O.Option<ReviewDecision>): ReviewDecision =>
  O.match(decision, {
    onNone: () => ReviewDecision.make({ place: leftOut(false) }),
    onSome: (decision) => ReviewDecision.make({ ...decision, place: leftOut(remembersKeep(decision.place)) })
  })

/**
 * Re-evaluates a row against its edited cells and returns any remaining problem.
 *
 * @category models
 */
export type Recheck = (input: {
  readonly row: ReviewRow
  readonly cells: Readonly<Record<string, string>>
}) => O.Option<Problem>

/**
 * Whether a problem kind can be settled on this screen, from the caller's kinds (`ProblemKind.fixable`).
 *
 * @category models
 */
export type Fixable = (kind: string) => boolean

const allFixable: Fixable = () => true

/**
 * The kinds nothing on this screen can settle, as a test on a kind's id.
 *
 * @category predicates
 */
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
 * **Example** (Explaining which kept row displaced this one)
 *
 * ```ts
 * import { leftOutForKept } from "@inventory/review/Draft/Standing.rules"
 *
 * leftOutForKept("4") // => "Row 4 was kept, so this row is left out."
 * ```
 *
 * @category formatting
 */
export const leftOutForKept = (kept: string): string => `Row ${kept} was kept, so this row is left out.`

/** Apply the file's fixes, then the person's accepted proposals and edits in their original order. */
const rowChanges = (input: {
  readonly row: ReviewRow
  readonly original: TotalCells
  readonly decision: O.Option<ReviewDecision>
  readonly rejects: boolean
}) => {
  const { row, original, decision, rejects } = input
  const accepted = (fix: Fix) => O.exists(decision, (choice) => A.contains(choice.accepted, fix.column))
  const reverted = (fix: Fix) => O.exists(decision, (choice) => A.contains(choice.reverted, fix.column))
  const edited = (column: string) => O.exists(decision, (choice) => R.has(choice.edits, column))
  // A file column named `__proto__` is an ordinary key in these maps.
  const marked = MutableHashMap.empty<string, CellMark>()
  const writes = MutableHashMap.empty<string, string>()
  let auto = false
  let took = false
  const apply = (change: { readonly fix: Fix; readonly accepted: boolean }) => {
    const { fix } = change
    if (change.accepted) took = true
    else auto = true
    MutableHashMap.set(marked, fix.column, appliedMark(fix, originText(original, fix.column), change.accepted))
    MutableHashMap.set(writes, fix.column, fix.to)
  }
  const settled = (problem: Problem): Problem =>
    rejects && O.exists(Problem.fixOf(problem), reverted) ? Problem.withoutFix(problem) : problem
  const open = A.map(O.toArray(ReviewRow.problemOf(row)), settled)
  for (const fix of row.applied) {
    if (reverted(fix)) {
      open.push(
        Problem.make({
          kind: fix.kind,
          answer: rejects
            ? ({ kind: "Type", column: fix.column } satisfies ProblemAnswer)
            : ({ kind: "Fix", fix, column: O.some(fix.column) } satisfies ProblemAnswer),
          reason: fix.reason
        })
      )
    } else apply({ fix, accepted: accepted(fix) })
  }
  const pending: Array<Problem> = []
  A.forEach(open, (candidate) => {
    if (O.exists(Problem.columnOf(candidate), edited)) return
    const fix = O.filter(Problem.fixOf(candidate), accepted)
    O.match(fix, {
      onNone: () => {
        pending.push(candidate)
      },
      onSome: (acceptedFix) => apply({ fix: acceptedFix, accepted: true })
    })
  })
  const typedEdits = A.flatMap(O.toArray(decision), (choice) => R.toEntries(choice.edits))
  for (const [column, value] of typedEdits) {
    MutableHashMap.set(marked, column, typedMark(originText(original, column), value))
    MutableHashMap.set(writes, column, value)
  }
  // Only a write needs a new sparse record. Spread defines even reserved names as own keys.
  const written = MutableHashMap.size(writes) === 0 ? row.cells : { ...row.cells, ...R.fromEntries(writes) }
  return { marked, written, pending, settled, auto, took, typed: A.isReadonlyArrayNonEmpty(typedEdits) }
}

type RivalContext = {
  readonly row: ReviewRow
  readonly decision: O.Option<ReviewDecision>
  readonly rivals: Rivals
}

/** A kept row leaves undecided rivals out. A rival kept or decided on purpose still contends. */
const resolveRivals = (
  input: RivalContext & {
    readonly candidate: Problem
    readonly named: ReadonlyArray<string>
  }
) => {
  const { candidate, named, rivals, row, decision } = input
  const column = Problem.columnOf(candidate)
  const standings = A.map(named, (id) => [id, rivals.standing(id, column)] as const)
  const keptRival = A.findFirst(standings, ([, standing]) => Standing.is.Kept(standing))
  const keeper = O.orElse(
    O.map(keptRival, ([id]) => id),
    () => O.flatMap(ReviewRow.leftOutOf(row), () => A.head(named))
  )
  if (!ReviewDecision.protectsRival(decision) && O.isSome(keeper)) return { keeper, problem: O.none<Problem>() }

  const kept = O.isSome(keptRival) || O.exists(decision, (choice) => remembersKeep(choice.place))
  const contending = A.map(
    A.filter(standings, ([, standing]) => !(Standing.is.Gone(standing) || (kept && Standing.is.Undecided(standing)))),
    ([id]) => id
  )
  const problem = A.match(contending, {
    onEmpty: () => O.none<Problem>(),
    onNonEmpty: (ids) => O.some(ids.length === named.length ? candidate : Problem.withRivals(candidate, ids))
  })
  return { keeper: O.none<string>(), problem }
}

/** Keep the first open problem and the first rival whose keep left this row out. */
const problemsAfterRivals = (input: RivalContext & { readonly pending: ReadonlyArray<Problem> }) => {
  let problem = O.none<Problem>()
  let keeper = O.none<string>()
  let rival = O.none<Problem>()
  for (const candidate of input.pending) {
    if (O.isNone(candidate.rivals)) {
      problem = O.orElse(problem, () => O.some(candidate))
      continue
    }
    const result = resolveRivals({ ...input, candidate, named: candidate.rivals.value })
    problem = O.orElse(problem, () => result.problem)
    keeper = O.orElse(keeper, () => result.keeper)
    rival = O.orElse(rival, () => O.map(result.keeper, (id) => Problem.withRivals(Problem.withoutFix(candidate), [id])))
  }
  // A kept row can name this row even when the displayed problem names nobody.
  if (!ReviewDecision.protectsRival(input.decision))
    keeper = O.orElse(keeper, () => input.rivals.keeperOf(input.row.id))
  return { problem, keeper, rival }
}

/** Only typed values need the caller's rules run again. A copy problem survives a clean recheck. */
const recheckedProblem = (input: {
  readonly changes: ReturnType<typeof rowChanges>
  readonly row: ReviewRow
  readonly recheck: O.Option<Recheck>
  readonly problem: O.Option<Problem>
}) => {
  const { changes, row, recheck, problem } = input
  if (!changes.typed || O.isNone(recheck)) return O.map(problem, changes.settled)
  const checked = recheck.value({ row, cells: changes.written })
  return O.map(
    O.orElse(checked, () => O.filter(problem, (issue) => O.isSome(issue.rivals))),
    changes.settled
  )
}

const readyDecision = (
  input: RivalContext & { readonly changes: ReturnType<typeof rowChanges> }
): O.Option<Decided> => {
  if (input.changes.typed) return O.some("Edited")
  if (O.exists(input.decision, (choice) => remembersKeep(choice.place)) && input.rivals.keeps(input.row.id))
    return O.some("Kept")
  if (input.changes.took) return O.some("Accepted")
  return input.changes.auto ? O.some("Auto") : O.none()
}

const problemView = (input: {
  readonly common: Pick<RowView, "row" | "cells" | "original" | "written" | "marks">
  readonly problem: Problem
  readonly fixable: Fixable
}): RowView => {
  const { common, problem, fixable } = input
  if (!fixable(problem.kind)) return { ...common, status: "Cannot", problem }
  const blocked = O.match(
    RowStanding.matchOrElse(common.row.standing, { Problem: (standing) => standing.blocked }, () => O.none()),
    { onNone: () => O.contains(problem.tone, "Blocker"), onSome: identity }
  )
  return { ...common, status: "Needs", problem, blocked }
}

/** A caller-supplied reason takes precedence over the inferred kept rival's name. */
const exclusion = (input: RivalContext & { readonly keeper: O.Option<string> }) => {
  const manual = leftOutRow(input.decision)
  const supplied = ReviewRow.leftOutOf(input.row)
  const keptBy = manual || O.isSome(supplied) ? O.none<string>() : O.map(input.keeper, input.rivals.name)
  const reason = manual ? O.none<string>() : O.orElse(supplied, () => O.map(keptBy, leftOutForKept))
  return { out: manual || O.isSome(reason), reason, keptBy }
}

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
    const context = { row, decision, rivals }
    const changes = rowChanges({ row, original, decision, rejects })
    const remaining = problemsAfterRivals({ ...context, pending: changes.pending })
    const problem = recheckedProblem({ row, changes, recheck, problem: remaining.problem })
    const cells = changes.written === row.cells ? original : totalCells(columns, changes.written)
    const proposal = O.flatMap(problem, Problem.fixOf)
    if (O.isSome(proposal) && !leftOutRow(decision)) {
      const fix = proposal.value
      MutableHashMap.set(changes.marked, fix.column, proposalMark(fix, originText(cells, fix.column)))
    }
    const common = { row, cells, original, written: changes.written, marks: R.fromEntries(changes.marked) }
    const { out, reason, keptBy } = exclusion({ ...context, keeper: remaining.keeper })
    if (out)
      return {
        ...common,
        status: "Out",
        problem,
        keptBy,
        leftOut: reason,
        rival: O.flatMap(reason, () => remaining.rival)
      }
    if (O.isSome(problem)) return problemView({ common, problem: problem.value, fixable })
    return { ...common, status: "Ready", decided: readyDecision({ ...context, changes }) }
  }
)

/**
 * Every row as it stands now, in file order. Rows without a decision reuse one cached answer.
 *
 * @category getters
 */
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
  const keptOver = MutableHashMap.empty<string, string>()
  // The kept rows a row is left out for now: by this rule, or by the caller's (it names the kept row first).
  const keeping = MutableHashSet.empty<string>()
  if (!none) {
    let anyKept = false
    for (const [rowId, decision] of decisions) {
      if (!isKept(decision.place)) continue
      anyKept = true
      const problem = O.flatMap(MutableHashMap.get(indexed(), rowId), ReviewRow.problemOf)
      if (O.isNone(problem) || O.isNone(problem.value.rivals)) continue
      const column = Problem.columnOf(problem.value)
      if (O.exists(column, (column) => R.has(decision.edits, column))) continue
      for (const rival of problem.value.rivals.value) {
        if (!MutableHashMap.has(keptOver, rival)) MutableHashMap.set(keptOver, rival, rowId)
        if (Standing.is.Undecided(standing(rival, column))) MutableHashSet.add(keeping, rowId)
      }
    }
    if (anyKept)
      for (const row of input.rows) {
        if (!RowStanding.guards.LeftOut(row.standing)) continue
        const kept = O.flatMap(
          O.flatMap(row.standing.problem, (problem) => problem.rivals),
          A.head
        )
        if (O.isSome(kept)) MutableHashSet.add(keeping, kept.value)
      }
  }
  const rivals: Rivals = {
    keeperOf: (rowId) => MutableHashMap.get(keptOver, rowId),
    standing,
    keeps: (rowId) => MutableHashSet.has(keeping, rowId),
    name: (rowId) => O.match(MutableHashMap.get(indexed(), rowId), { onNone: () => rowId, onSome: ReviewRow.nameOf })
  }
  return A.map(input.rows, (row) => {
    const decision = none ? noDecision : decisionOf(row.id)
    if (
      O.isNone(decision) &&
      (none ||
        (!O.exists(ReviewRow.problemOf(row), (problem) => O.isSome(problem.rivals)) &&
          !MutableHashMap.has(keptOver, row.id)))
    ) {
      return viewUntouched(row, fixable, input.columns)
    }
    return build(row, decision, rivals, input.recheck, fixable, input.rejects === true, input.columns)
  })
}
