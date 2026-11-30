/**
 * How a row stands after the person's decisions: its cells, its marks, the problem still open, and where its rivals
 * leave it. The one thing a reader must not break: a proposal never replaces a decision the person already made.
 * The review package's own: `ReviewDraft.rules.ts` hands `viewRows` and the words of a left-out row on.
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

import { ReviewDecision, RowPlace, isKept, isLeftOut, leftOut } from "../../ReviewDecision.schema.ts"
import type {
  CellMark,
  Decided,
  Fix,
  ProblemKind,
  ReviewColumn,
  ReviewRow,
  ReviewState,
  RowDecision,
  RowView
} from "../../ReviewRegion.schema.ts"
import { Problem } from "../../ReviewRegion.schema.ts"
import { originText, totalCells } from "../schema/totalCells.ts"

/**
 * How a sentence names a row after "row": its label when the caller gave one ("8 · Feb", one of several records on
 * line 8), otherwise its line.
 *
 * @example rowName({ id: "row-8.2", line: 8, label: "8 · Feb", cells: {} }) // "8 · Feb"
 */
export const rowName = (row: Pick<ReviewRow, "line" | "label">): string =>
  O.match(row.label, { onNone: () => String(row.line), onSome: (label) => label })

/** Kept over its rivals, now or before it was left out: what today's rows read as the `kept` flag. */
const keptFlag = (decision: RowDecision): boolean =>
  isKept(decision.place) || (RowPlace.guards.leftOut(decision.place) && decision.place.wasKept)

/** True when the person left the row out. */
const leftOutRow = (decision: O.Option<RowDecision>): boolean => O.isSome(decision) && isLeftOut(decision.value.place)

/** The decision with the row left out, remembering whether it had been kept. */
export const leaveOut = (decision: O.Option<RowDecision>): RowDecision =>
  O.match(decision, {
    onNone: () => ReviewDecision.make({ place: leftOut(false) }),
    onSome: (decision) => ReviewDecision.make({ ...decision, place: leftOut(keptFlag(decision)) })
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

/** Whether the person has said anything about this row. Proposals and group actions leave such rows alone. */
export const decidedByPerson = (decision: O.Option<RowDecision>): boolean =>
  O.exists(decision, (d) => isLeftOut(d.place) || keptFlag(d) || A.isReadonlyArrayNonEmpty(R.keys(d.edits)))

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

const sourceOf = (fix: Fix): "rule" | "model" | "unknown" =>
  O.match(fix.by, { onNone: () => "unknown", onSome: (by) => by })

/** A problem with its proposal taken off: what is left once the person rejected it. */
const withoutFix = (problem: Problem): Problem => ({ ...problem, fix: O.none() })

/** What a row with no decision has accepted, undone and typed: nothing, the same two objects for every such row. */
const noColumns: ReadonlyArray<string> = []
const noEdits: Readonly<Record<string, string>> = {}

/**
 * Where a rival stands, as the row that shares a column's value with it reads it: gone (left out, or given a new
 * value in the column they shared), kept over the others, decided on purpose some other way (a typed value), or
 * undecided, which is also a rival whose only decisions are accepted or undone fixes.
 */
type Standing = "gone" | "kept" | "decided" | "undecided"

/** The rivals of a row as `build` reads them: where each stands, and how a sentence names it. */
type Rivals = {
  readonly standing: (rowId: string, column: O.Option<string>) => Standing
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
  standing: () => "undecided",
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

/** Why a row is left out when the person left it out themselves, as the Reason column says it. */
export const leftOutByPerson = "You left this row out."

const build: {
  (
    decision: O.Option<RowDecision>,
    rivals: Rivals,
    recheck: O.Option<Recheck>,
    fixable: Fixable,
    rejects: boolean,
    columns: ReadonlyArray<ReviewColumn>
  ): (row: ReviewRow) => RowView
  (
    row: ReviewRow,
    decision: O.Option<RowDecision>,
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
    decision: O.Option<RowDecision>,
    rivals: Rivals,
    recheck: O.Option<Recheck>,
    fixable: Fixable,
    rejects: boolean,
    columns: ReadonlyArray<ReviewColumn>
  ): RowView => {
    const original = totalCells(columns, row.cells)
    if (row.stored === true)
      return {
        row,
        status: "stored",
        cells: original,
        original,
        written: row.cells,
        marks: {},
        problem: O.none(),
        blocked: false,
        decided: O.none(),
        leftOut: O.none(),
        rival: O.none()
      }
    const marks: Record<string, CellMark> = {}
    const reverted = O.isSome(decision) ? decision.value.reverted : noColumns
    // Where a fix the person undid or rejected stays rejected (`rejects`), its problem is left without the proposal:
    // the file's value stands and the row waits for a typed value.
    const gone = (fix: O.Option<Fix>): boolean => rejects && O.exists(fix, (fix) => A.contains(reverted, fix.column))
    const open: Array<Problem> = A.map(O.toArray(row.problem), (problem) =>
      gone(problem.fix) ? withoutFix(problem) : problem
    )
    const accepted = O.isSome(decision) ? decision.value.accepted : noColumns
    const edits = O.isSome(decision) ? decision.value.edits : noEdits
    // Only a write needs its own sparse working copy; a plain row already has an immutable source record.
    const cells: Record<string, string> =
      A.isReadonlyArrayEmpty(row.applied) && A.isReadonlyArrayEmpty(accepted) && R.isEmptyRecord(edits)
        ? row.cells
        : { ...row.cells }
    let auto = false
    let took = false

    for (const fix of row.applied) {
      if (A.contains(reverted, fix.column))
        open.push(
          Problem.make({
            kind: fix.kind,
            column: O.some(fix.column),
            fix: rejects ? O.none() : O.some(fix),
            reason: fix.reason
          })
        )
      else {
        if (A.contains(accepted, fix.column)) took = true
        else auto = true
        marks[fix.column] = {
          state: "applied" as const,
          from: originText(original, fix.column),
          to: fix.to,
          by: sourceOf(fix),
          fix: O.some(fix),
          accepted: A.contains(accepted, fix.column)
        }
        cells[fix.column] = fix.to
      }
    }

    let problem: O.Option<Problem> = O.none()
    // The kept rival whose keep leaves this row out: a keep is one decision, on the kept row, and nothing is written
    // here. A row the person kept, or typed a value on, is never left out this way: it stays a question.
    let keeper: O.Option<string> = O.none()
    // What such a row still offers: the problem it shared with the kept row, that row its one rival.
    let rival: O.Option<Problem> = O.none()
    const own = decidedByPerson(decision)
    for (const candidate of open) {
      const column = candidate.column
      if (O.exists(column, (column) => R.has(edits, column))) continue
      if (O.isSome(candidate.fix) && A.contains(accepted, candidate.fix.value.column)) {
        const fix = candidate.fix.value
        marks[fix.column] = {
          state: "applied" as const,
          from: originText(original, fix.column),
          to: fix.to,
          by: sourceOf(fix),
          fix: O.some(fix),
          accepted: true
        }
        cells[fix.column] = fix.to
        took = true
        continue
      }
      if (O.isSome(candidate.rivals)) {
        const named = candidate.rivals.value
        const standings = A.map(named, (rival) => [rival, rivals.standing(rival, column)] as const)
        const keptRival = A.findFirst(standings, ([, standing]) => standing === "kept")
        // The caller's rule already left the row out: the rival it names is the kept row, whatever is known of it here.
        const keptFor = O.orElse(
          O.map(keptRival, ([id]) => id),
          () => O.flatMap(row.leftOut, () => A.head(named))
        )
        if (!own && O.isSome(keptFor)) {
          const id = keptFor.value
          keeper = O.orElse(keeper, () => O.some(id))
          rival = O.orElse(rival, () => O.some({ ...withoutFix(candidate), rivals: O.some([id]) }))
          continue
        }
        // Once a row is kept, its undecided rivals are left out for it: only a rival kept or decided on purpose still
        // contends, and then both rows wait.
        const kept = O.isSome(keptRival) || (O.isSome(decision) && keptFlag(decision.value))
        // The question names only the rivals that still contend: a rival gone, or left out by this keep, is no longer
        // a row to compare with or to keep over.
        const contending = A.map(
          A.filter(standings, ([, standing]) => !(standing === "gone" || (kept && standing === "undecided"))),
          ([id]) => id
        )
        if (A.isReadonlyArrayEmpty(contending)) continue
        if (O.isNone(problem))
          problem = O.some(
            contending.length === named.length ? candidate : { ...candidate, rivals: O.some(contending) }
          )
        continue
      }
      if (O.isNone(problem)) problem = O.some(candidate)
    }
    // A kept row names this one as its rival though the problem shown here is another: its keep leaves this row out too.
    if (!own && O.isNone(keeper)) keeper = rivals.keeperOf(row.id)

    let typed = false
    for (const [column, value] of R.toEntries(edits)) {
      marks[column] = {
        state: "applied" as const,
        from: originText(original, column),
        to: value,
        by: "you",
        fix: O.none(),
        accepted: false
      }
      cells[column] = value
      typed = true
    }
    // The caller's rules never saw a typed value, so they look at the row again. Accepted fixes came from them.
    // What the rules say then stands, a row they find nothing wrong with included: a pick written to another column
    // (an empty Discontinued on) settles a question asked on this one. Only a copy's problem is kept when they find
    // nothing, since whether it was kept is a decision they do not see.
    if (typed && O.isSome(recheck))
      problem = O.orElse(recheck.value({ row, cells }), () => O.filter(problem, (problem) => O.isSome(problem.rivals)))
    problem = O.map(problem, (problem) => (gone(problem.fix) ? withoutFix(problem) : problem))

    const complete = auto || took || typed ? totalCells(columns, cells) : original
    const proposal = O.flatMap(problem, (problem) => problem.fix)
    if (O.isSome(proposal) && !leftOutRow(decision)) {
      const fix = proposal.value
      marks[fix.column] = {
        state: "proposed" as const,
        from: originText(complete, fix.column),
        to: fix.to,
        by: sourceOf(fix),
        fix
      }
    }

    // Left out by the caller's rule, or by this one: the sentence that says why, naming the kept row.
    const ruled: O.Option<string> = leftOutRow(decision)
      ? O.none()
      : O.orElse(row.leftOut, () => O.map(keeper, (kept) => leftOutForKept(rivals.name(kept))))
    // A problem nothing here can settle is counted apart from the ones the person can decide.
    const offered = O.flatMap(ruled, () => rival)
    const status =
      leftOutRow(decision) || O.isSome(ruled)
        ? "out"
        : O.match(problem, {
            onNone: () => "ready" as const,
            onSome: (problem) => (fixable(problem.kind) ? ("needs" as const) : ("cannot" as const))
          })
    if (O.isSome(problem)) {
      const blocked =
        status === "needs" &&
        O.match(row.blocked, { onNone: () => O.contains(problem.value.tone, "blocker"), onSome: (blocked) => blocked })
      return {
        row,
        status,
        cells: complete,
        original,
        written: cells,
        marks,
        problem,
        blocked,
        decided: O.none(),
        leftOut: ruled,
        rival: offered
      }
    }
    const decided: O.Option<Decided> = typed
      ? O.some("edited")
      : O.isSome(decision) && keptFlag(decision.value) && rivals.keeps(row.id)
        ? O.some("kept")
        : took
          ? O.some("accepted")
          : auto
            ? O.some("auto")
            : O.none()
    return {
      row,
      status,
      cells: complete,
      original,
      written: cells,
      marks,
      problem: O.none(),
      blocked: false,
      decided: status === "ready" ? decided : O.none(),
      leftOut: ruled,
      rival: offered
    }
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
   * A fix whose column is in `RowDecision.reverted` is rejected, not offered again: the file's value stands and the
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
  const byRow: Readonly<Record<string, O.Option<RowDecision>>> = R.fromEntries(
    HashMap.map(decisions, (decision) => O.some(decision))
  )
  // Missing decisions remain None; existing wrapped decisions are reused without copying.
  Object.setPrototypeOf(byRow, null)
  const noDecision = O.none<RowDecision>()
  const decisionOf = (rowId: string): O.Option<RowDecision> => O.flatten(O.fromUndefinedOr(byRow[rowId]))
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
  const standing: Rivals["standing"] = (rowId, column) => {
    const decision = decisionOf(rowId)
    if (O.isNone(decision)) return "undecided"
    if (isLeftOut(decision.value.place)) return "gone"
    if (O.exists(column, (column) => R.has(decision.value.edits, column))) return "gone"
    return isKept(decision.value.place) ? "kept" : decidedByPerson(decision) ? "decided" : "undecided"
  }
  const keptOver = MutableHashMap.empty<string, string>()
  // The kept rows a row is left out for now: by this rule, or by the caller's (it names the kept row first).
  const keeping = MutableHashSet.empty<string>()
  if (!none) {
    let anyKept = false
    for (const [rowId, decision] of decisions) {
      if (!isKept(decision.place)) continue
      anyKept = true
      const problem = O.flatMap(MutableHashMap.get(indexed(), rowId), (row) => row.problem)
      if (O.isNone(problem) || O.isNone(problem.value.rivals)) continue
      if (O.exists(problem.value.column, (column) => R.has(decision.edits, column))) continue
      for (const rival of problem.value.rivals.value) {
        if (!MutableHashMap.has(keptOver, rival)) MutableHashMap.set(keptOver, rival, rowId)
        if (standing(rival, problem.value.column) === "undecided") MutableHashSet.add(keeping, rowId)
      }
    }
    if (anyKept)
      for (const row of input.rows) {
        if (O.isNone(row.leftOut)) continue
        const kept = O.flatMap(
          O.flatMap(row.problem, (problem) => problem.rivals),
          A.head
        )
        if (O.isSome(kept)) MutableHashSet.add(keeping, kept.value)
      }
  }
  const rivals: Rivals = {
    keeperOf: (rowId) => MutableHashMap.get(keptOver, rowId),
    standing,
    keeps: (rowId) => MutableHashSet.has(keeping, rowId),
    name: (rowId) => O.match(MutableHashMap.get(indexed(), rowId), { onNone: () => rowId, onSome: rowName })
  }
  return A.map(input.rows, (row) => {
    const decision = none ? noDecision : decisionOf(row.id)
    if (
      O.isNone(decision) &&
      (none || (!O.exists(row.problem, (problem) => O.isSome(problem.rivals)) && !MutableHashMap.has(keptOver, row.id)))
    ) {
      return viewUntouched(row, fixable, input.columns)
    }
    return build(row, decision, rivals, input.recheck, fixable, input.rejects === true, input.columns)
  })
}
