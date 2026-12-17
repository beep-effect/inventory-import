/**
 * How a row stands after the person's decisions: its cells, its marks, the problem still open, and where its rivals
 * leave it. The one thing a reader must not break: a proposal never replaces a decision the person already made.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import type { ProblemAnswer } from "../Region/values/ProblemAnswer.value.ts"
import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import { RivalGroup } from "../Region/values/RivalGroup.value.ts"
import { RowStanding } from "../Region/values/RowStanding.value.ts"
import { $I } from "../internal/identity.ts"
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
    onSome: (decision) =>
      ReviewDecision.make(Struct.assign(decision, { place: leftOut(remembersKeep(decision.place)) }))
  })

/**
 * Re-evaluates a row against its edited cells and returns any remaining problem.
 *
 * @category models
 */
export type Recheck = (input: {
  readonly row: ReviewRow
  readonly cells: R.ReadonlyRecord<string, string>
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
 * @category constructors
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
  O.fromUndefinedOr(untouched.get(row)).pipe(
    O.filter((known) => known.fixable === fixable && known.columns === columns),
    O.match({
      onSome: (known) => known.view,
      onNone: () => {
        const view = build(row, O.none(), undecidedRivals, O.none(), fixable, false, columns)
        untouched.set(row, { columns, fixable, view })
        return view
      }
    })
  )
)

const Standing = LiteralKit(["Gone", "Kept", "Decided", "Undecided"]).pipe(
  $I.annotate("Standing", { description: "Whether a rival still contends for the same key" })
)
type Standing = typeof Standing.Type

/** Some rows of a group, as a group of their own: how many, the group (none when there are none) and their ids. */
type Narrowed = {
  readonly count: number
  readonly group: O.Option<RivalGroup>
  readonly members: MutableHashSet.MutableHashSet<string>
}

/**
 * Where the rows of one group stand, worked out once for every row that names the group: so a key on thousands of
 * rows costs thousands of steps, not their square.
 */
type GroupStanding = {
  /** The ids of the group, to tell whether a row is one of them. */
  readonly members: MutableHashSet.MutableHashSet<string>
  /** The first two kept rows, in the group's order: a row's kept rival is the first that is not itself. */
  readonly kept: ReadonlyArray<string>
  /** The rows of the group that are not gone. */
  readonly open: Narrowed
  /** The rows of the group kept or decided on purpose. */
  readonly firm: Narrowed
}

/** The rows of a group whose standing passes, as a group of their own: the group itself when every row does. */
const narrowedTo: {
  (ids: ReadonlyArray<string>): (group: RivalGroup) => Narrowed
  (group: RivalGroup, ids: ReadonlyArray<string>): Narrowed
} = dual(2, (group: RivalGroup, ids: ReadonlyArray<string>): Narrowed => ({
  count: ids.length,
  group: A.isReadonlyArrayEmpty(ids)
    ? O.none()
    : O.some(ids.length === group.ids.length ? group : RivalGroup.make({ ids })),
  members: MutableHashSet.fromIterable(ids)
}))

/** One group's standing, in one pass over it. */
const groupStanding: {
  (standingOf: (rowId: string) => Standing): (group: RivalGroup) => GroupStanding
  (group: RivalGroup, standingOf: (rowId: string) => Standing): GroupStanding
} = dual(2, (group: RivalGroup, standingOf: (rowId: string) => Standing): GroupStanding => {
  const standings = A.map(group.ids, (id) => [id, standingOf(id)] as const)
  const open = A.filter(standings, ([, standing]) => !Standing.is.Gone(standing))
  const firm = A.filter(open, ([, standing]) => !Standing.is.Undecided(standing))
  const idsOf = (some: ReadonlyArray<readonly [string, Standing]>) => A.map(some, ([id]) => id)
  return {
    members: MutableHashSet.fromIterable(group.ids),
    kept: idsOf(
      A.take(
        A.filter(firm, ([, standing]) => Standing.is.Kept(standing)),
        2
      )
    ),
    open: narrowedTo(group, idsOf(open)),
    firm: narrowedTo(group, idsOf(firm))
  }
})

/** The rows still contending with a row, without the row itself, and those rows as a group. */
type Contenders = { readonly count: number; readonly group: O.Option<RivalGroup> }

/**
 * Who still contends with a row of a group: once a rival is kept, only the rows kept or decided on purpose; until
 * then every row that is not gone.
 */
const contendersOf: {
  (of: { readonly rowId: string; readonly kept: boolean }): (side: GroupStanding) => Contenders
  (side: GroupStanding, of: { readonly rowId: string; readonly kept: boolean }): Contenders
} = dual(2, (side: GroupStanding, of: { readonly rowId: string; readonly kept: boolean }): Contenders => {
  const narrowed = of.kept ? side.firm : side.open
  return { count: narrowed.count - (MutableHashSet.has(narrowed.members, of.rowId) ? 1 : 0), group: narrowed.group }
})

/** The rivals of a row as `build` reads them: where each stands, and how a sentence names it. */
type Rivals = {
  readonly standing: {
    (column: O.Option<string>): (rowId: string) => Standing
    (rowId: string, column: O.Option<string>): Standing
  }
  /** Where the rows of a group stand, read with the column its problem is in: worked out once per group. */
  readonly group: {
    (column: O.Option<string>): (group: RivalGroup) => GroupStanding
    (group: RivalGroup, column: O.Option<string>): GroupStanding
  }
  readonly name: (rowId: string) => string
  /**
   * The kept row that names this row among its rivals, for a row whose own displayed problem names no rival (it
   * shows another problem first): the keep leaves it out all the same.
   */
  readonly keeperOf: (rowId: string) => O.Option<string>
  /**
   * Whether a row is left out for this kept row now. A kept row reads "Kept" only while one is: once every rival has its own value or was left out by the person, the keep
   * leaves nothing out and the row is ready like any other.
   */
  readonly keeps: (rowId: string) => boolean
}

/** What a memo holds under a key, worked out and held the first time the key is asked for. */
const remembered: {
  <K extends object, V>(key: K, make: () => V): (memo: WeakMap<K, V>) => V
  <K extends object, V>(memo: WeakMap<K, V>, key: K, make: () => V): V
} = dual(3, <K extends object, V>(memo: WeakMap<K, V>, key: K, make: () => V): V => {
  const known = O.fromUndefinedOr(memo.get(key))
  if (O.isSome(known)) return known.value
  const made = make()
  memo.set(key, made)
  return made
})

// Each group as it stands while nobody has decided on any row: the same whatever the column, so worked out once.
const untouchedGroups = new WeakMap<RivalGroup, GroupStanding>()

/** No rival has a decision: every one is undecided, and none is ever named. */
const undecidedRivals: Rivals = {
  standing: dual(2, (_rowId: string, _column: O.Option<string>): Standing => Standing.Enum.Undecided),
  group: dual(2, (group: RivalGroup, _column: O.Option<string>): GroupStanding =>
    remembered(untouchedGroups, group, () => groupStanding(group, () => Standing.Enum.Undecided))
  ),
  name: identity,
  keeperOf: () => O.none(),
  keeps: () => false
}

/**
 * Why a row is left out when another row with its key was kept.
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
  const settled = (problem: Problem): Problem =>
    rejects && O.exists(Problem.fixOf(problem), reverted) ? Problem.withoutFix(problem) : problem
  const writeFix = (fix: Fix) => ({
    column: fix.column,
    value: fix.to,
    mark: appliedMark(fix, originText(original, fix.column), accepted(fix))
  })
  const [reopened, active] = A.partition(row.applied, (fix) => (reverted(fix) ? Result.succeed(fix) : Result.fail(fix)))
  const open = A.appendAll(
    ReviewRow.problemOf(row).pipe(O.map(settled), O.toArray),
    A.map(reopened, (fix) =>
      Problem.make({
        kind: fix.kind,
        answer: rejects
          ? ({ kind: "Type", column: fix.column } satisfies ProblemAnswer)
          : ({ kind: "Fix", fix, column: O.some(fix.column) } satisfies ProblemAnswer),
        reason: fix.reason
      })
    )
  )
  const [taken, pending] = A.partition(
    Iterable.filter(open, (candidate) => !O.exists(Problem.columnOf(candidate), edited)),
    (candidate) => {
      const fix = O.filter(Problem.fixOf(candidate), accepted)
      return O.isSome(fix) ? Result.succeed(fix.value) : Result.fail(candidate)
    }
  )
  const typedEdits = A.flatMap(O.toArray(decision), (choice) =>
    R.collect(choice.edits, (column, value) => ({
      column,
      value,
      mark: typedMark(originText(original, column), value)
    }))
  )
  const writes = [...A.map(active, writeFix), ...A.map(taken, writeFix), ...typedEdits]
  // Later writes win. An untouched row keeps its original sparse record, including its identity.
  const written = A.isReadonlyArrayEmpty(writes)
    ? row.cells
    : {
        ...row.cells,
        ...R.fromIterableWith(writes, (item) => [item.column, item.value] as const)
      }
  const marks = R.fromIterableWith(writes, (item) => [item.column, item.mark] as const)
  const auto = A.some(active, (fix) => !accepted(fix))
  const took = A.isReadonlyArrayNonEmpty(taken) || A.some(active, accepted)
  return { marks, written, pending, settled, auto, took, typed: A.isReadonlyArrayNonEmpty(typedEdits) }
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
    readonly group: RivalGroup
  }
) => {
  const { candidate, group, rivals, row, decision } = input
  // The row's rivals are its group without itself: the group is read once for all its rows.
  const side = rivals.group(group, Problem.columnOf(candidate))
  const keptRival = A.findFirst(side.kept, (id) => id !== row.id)
  const keeper = keptRival.pipe(O.orElse(() => O.flatMap(ReviewRow.leftOutOf(row), () => group.firstOtherThan(row.id))))
  if (!ReviewDecision.protectsRival(decision) && O.isSome(keeper)) return { keeper, problem: O.none<Problem>() }

  const kept = O.isSome(keptRival) || O.exists(decision, (choice) => remembersKeep(choice.place))
  const contenders = contendersOf(side, { rowId: row.id, kept })
  // While every other row of the group contends, the problem names the group as it came.
  const named = group.ids.length - (MutableHashSet.has(side.members, row.id) ? 1 : 0)
  const problem = contenders.group.pipe(
    O.filter(() => contenders.count > 0),
    O.map((others) => (contenders.count === named ? candidate : Problem.withRivals(candidate, others)))
  )
  return { keeper: O.none<string>(), problem }
}

/** Keep the first open problem and the first rival whose keep left this row out. */
const problemsAfterRivals = (input: RivalContext & { readonly pending: ReadonlyArray<Problem> }) => {
  const first = { problem: O.none<Problem>(), keeper: O.none<string>(), rival: O.none<Problem>() }
  const found = A.reduce(input.pending, first, (state, candidate) => {
    if (O.isNone(candidate.rivals)) return { ...state, problem: O.orElse(state.problem, () => O.some(candidate)) }
    const result = resolveRivals({ ...input, candidate, group: candidate.rivals.value })
    return {
      problem: O.orElse(state.problem, () => result.problem),
      keeper: O.orElse(state.keeper, () => result.keeper),
      rival: O.orElse(state.rival, () =>
        O.map(result.keeper, (id) => Problem.withRivals(Problem.withoutFix(candidate), RivalGroup.make({ ids: [id] })))
      )
    }
  })
  // A kept row can name this row even when the displayed problem names nobody.
  if (ReviewDecision.protectsRival(input.decision)) return found
  return { ...found, keeper: O.orElse(found.keeper, () => input.rivals.keeperOf(input.row.id)) }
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
  return checked.pipe(
    O.orElse(() => O.filter(problem, (issue) => O.isSome(issue.rivals))),
    O.map(changes.settled)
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
    const marks =
      O.isSome(proposal) && !leftOutRow(decision)
        ? R.set(
            changes.marks,
            proposal.value.column,
            proposalMark(proposal.value, originText(cells, proposal.value.column))
          )
        : changes.marks
    const common = { row, cells, original, written: changes.written, marks }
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

/** A kept row whose own problem names a group, with that problem's column and its place in the walk of decisions. */
type Keep = {
  readonly rowId: string
  readonly at: number
  readonly group: RivalGroup
  readonly column: O.Option<string>
}

/**
 * Each row a keep leaves out, with the row kept over it: read from the kept rows' own problems, so a rival whose
 * displayed problem names nobody is still found. A group is walked once, by its first kept row, however many of its
 * rows are kept; a row's keeper is the first of the group's first two kept rows that is not itself, and a row in two
 * groups is kept over by the keep met first in the walk. Empty while nothing is kept.
 */
const keptOver = (keeps: ReadonlyArray<Keep>): MutableHashMap.MutableHashMap<string, Keep> => {
  const firstTwo = A.reduce(keeps, new WeakMap<RivalGroup, ReadonlyArray<Keep>>(), (byGroup, keep) =>
    byGroup.set(
      keep.group,
      O.fromUndefinedOr(byGroup.get(keep.group)).pipe(A.fromOption, A.flatten, A.append(keep), A.take(2))
    )
  )
  const twoOf = (keep: Keep): ReadonlyArray<Keep> =>
    O.fromUndefinedOr(firstTwo.get(keep.group)).pipe(A.fromOption, A.flatten)
  const over = MutableHashMap.empty<string, Keep>()
  for (const keep of A.filter(keeps, (keep) => O.exists(A.head(twoOf(keep)), (first) => first === keep))) {
    const two = twoOf(keep)
    for (const id of keep.group.ids) {
      const keeper = A.findFirst(two, (other) => other.rowId !== id)
      if (O.isNone(keeper)) continue
      if (
        !over.pipe(
          MutableHashMap.get(id),
          O.exists((known) => known.at <= keeper.value.at)
        )
      )
        MutableHashMap.set(over, id, keeper.value)
    }
  }
  return over
}

/** The kept row a caller's reason names first, for a row the caller left out. */
const callerKeeper = (row: ReviewRow): O.Option<string> =>
  RowStanding.guards.LeftOut(row.standing) ? O.flatMap(row.standing.problem, Problem.firstRivalOf(row.id)) : O.none()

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
  const byRow: R.ReadonlyRecord<string, O.Option<ReviewDecision>> = R.fromIterableWith(
    decisions,
    ([rowId, decision]) => [rowId, O.some(decision)]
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
  // Each group as it stands now, read with one column: worked out the first time a row names it, then shared.
  const groups = new WeakMap<RivalGroup, MutableHashMap.MutableHashMap<string, GroupStanding>>()
  const group: Rivals["group"] = dual(2, (named: RivalGroup, column: O.Option<string>): GroupStanding => {
    const byColumn = remembered(groups, named, () => MutableHashMap.empty<string, GroupStanding>())
    const at = O.match(column, { onNone: () => "none", onSome: (column) => `column:${column}` })
    const known = MutableHashMap.get(byColumn, at)
    if (O.isSome(known)) return known.value
    const made = groupStanding(named, (rowId) => standing(rowId, column))
    MutableHashMap.set(byColumn, at, made)
    return made
  })
  const anyKept = Iterable.some(decisions, ([, decision]) => isKept(decision.place))
  // Each kept row whose own problem names a group, in the order the decisions are walked, with its place in that walk.
  // A kept row that typed a value into the cell its group shares keeps nobody out.
  const keeps = decisions.pipe(
    Iterable.filterMap(([rowId, decision], at): Result.Result<Keep, void> => {
      if (!isKept(decision.place)) return Result.failVoid
      const problem = indexed().pipe(MutableHashMap.get(rowId), O.flatMap(ReviewRow.problemOf))
      if (O.isNone(problem) || O.isNone(problem.value.rivals)) return Result.failVoid
      const column = Problem.columnOf(problem.value)
      if (O.exists(column, (column) => R.has(decision.edits, column))) return Result.failVoid
      return Result.succeed({ rowId, at, group: problem.value.rivals.value, column })
    }),
    A.fromIterable
  )
  const over = keptOver(keeps)
  // A kept row reads "Kept" while a rival it names is still undecided, which its keep leaves out. The caller's reason
  // names the kept row first, even when the row's own displayed problem names nobody.
  const keeping = MutableHashSet.fromIterable(
    A.appendAll(
      A.map(
        A.filter(keeps, (keep) => {
          const side = group(keep.group, keep.column)
          const own =
            MutableHashSet.has(side.members, keep.rowId) && Standing.is.Undecided(standing(keep.rowId, keep.column))
          return side.open.count - side.firm.count - (own ? 1 : 0) > 0
        }),
        (keep) => keep.rowId
      ),
      anyKept ? A.getSomes(A.map(input.rows, callerKeeper)) : A.empty<string>()
    )
  )
  const rivals: Rivals = {
    keeperOf: (rowId) =>
      over.pipe(
        MutableHashMap.get(rowId),
        O.map((keep) => keep.rowId)
      ),
    standing,
    group,
    keeps: (rowId) => MutableHashSet.has(keeping, rowId),
    name: (rowId) =>
      indexed().pipe(MutableHashMap.get(rowId), O.match({ onNone: () => rowId, onSome: ReviewRow.nameOf }))
  }
  return A.map(input.rows, (row) => {
    const decision = none ? noDecision : decisionOf(row.id)
    if (
      O.isNone(decision) &&
      (none ||
        (!O.exists(ReviewRow.problemOf(row), (problem) => O.isSome(problem.rivals)) &&
          !MutableHashMap.has(over, row.id)))
    ) {
      return viewUntouched(row, fixable, input.columns)
    }
    return build(row, decision, rivals, input.recheck, fixable, input.rejects === true, input.columns)
  })
}
