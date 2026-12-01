/**
 * The review region's rules as pure functions, so they can be tested without a browser: how a row stands after the
 * person's decisions, the counts that must add up, what one accept may touch, and what the import button says.
 * The one thing a reader must not break: a proposal never replaces a decision the person already made.
 *
 * Collections are Effect's: `HashMap` and `HashSet` for what a step hands on (the decisions, an undo step, the
 * counts), `MutableHashMap` and `MutableHashSet` for what one function fills and reads. One `WeakMap` stays, where an
 * entry must go when its key does (the view of an untouched row): Effect has no weak collection.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ReviewDecision, isLeftOut, kept, putBack } from "./ReviewDecision.schema.ts"
import type {
  Choice,
  Counts,
  Fix,
  FixGroup,
  ProblemKind,
  ReviewColumn,
  ReviewState,
  ReviewWords,
  RowAction,
  RowDecision,
  Step,
  UndoStep
} from "./ReviewRegion.schema.ts"
import {
  Act,
  ActPart,
  AppliedHow,
  CellMark,
  ColumnMatch,
  HeldRow,
  ImportChange,
  ImportResult,
  Patch,
  Problem,
  ProblemAnswer,
  ReadyRow,
  ReviewRow,
  RowView,
  completeCounts,
  isTypedMark,
  notImported,
  openProblem,
  proposedMark
} from "./ReviewRegion.schema.ts"
import { ReviewText } from "./internal/ReviewText.rules.ts"
import type { Gathered } from "./internal/draft/groups.ts"
import { fixGroupOf, gathered, waitingGroups } from "./internal/draft/groups.ts"
import type { Fixable, Recheck } from "./internal/draft/standing.ts"
import { leaveOut, viewRows } from "./internal/draft/standing.ts"
import { choicesOf, columnFor, kindsOf, reasonOf, weakGuess } from "./internal/draft/words.ts"
import { $ReviewId } from "./internal/identity.ts"

// Handed on under this path from the package's own parts (`internal/draft/` and `internal/schema/`), so every caller
// reads this one module.
/** How a sentence names a row after "row". */
export const rowName = ReviewRow.nameOf

export { TotalCells, totalCells } from "./internal/schema/totalCells.ts"
export { heldCsv } from "./internal/draft/heldCsv.ts"
export { emptyState, fromDraft, proposing, restored, saved, toDraft } from "./internal/draft/state.ts"
export { fixableBy, leftOutByPerson, leftOutForKept, viewRows } from "./internal/draft/standing.ts"
export { kindCount, spellingOf, variantsText, visible, waitingGroups } from "./internal/draft/groups.ts"
export { decisionsLeft, entries, nextKind, nextProblem, queue, sections, workList } from "./internal/draft/lines.ts"
export type { WorkItem } from "./internal/draft/lines.ts"
export {
  askFor,
  choicesOf,
  choiceText,
  columnFor,
  groupUse,
  importSummary,
  inSentence,
  kindsOf,
  pickedChoice,
  reasonOf,
  rowsWord,
  shownWith,
  valueWords,
  weakGuess,
  whyWords
} from "./internal/draft/words.ts"

const $I = $ReviewId.create("ReviewDraft")

// ---------------------------------------------------------------------------------------------------------------
// Counts, filters, groups
// ---------------------------------------------------------------------------------------------------------------

/** A value a rule put in force by itself, which the person neither typed nor accepted. */
const byRule = (mark: CellMark): boolean => CellMark.guards.applied(mark) && AppliedHow.guards.ruled(mark.how)

/** A value in force that came from a fix: a rule's own, or one the person accepted. */
const fromFix = (mark: CellMark): boolean =>
  CellMark.guards.applied(mark) && AppliedHow.isAnyOf(["accepted", "ruled"])(mark.how)

/** Needs + cannot + ready + out + stored = total, and the kinds add up to needs. */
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
      out: () => {
        out += 1
      },
      stored: () => {
        stored += 1
      },
      ready: () => {
        ready += 1
      },
      cannot: () => {
        unfixable += 1
      },
      needs: (view) => {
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

/** The rule fixes in force, grouped the same way, so a group can be undone at once. */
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

// ---------------------------------------------------------------------------------------------------------------
// The person's actions. Each is one undo step.
// ---------------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------------
// A row's own answer: the one button (or set of buttons) that settles the problem the person can answer here, worked
// out once from the problem and the proposal in its cell. The table, the phone's card and the width of the actions
// column all draw from it, so the three can never disagree on which answer a row offers.
// ---------------------------------------------------------------------------------------------------------------

/**
 * A row's own answer. `Pick`: a pick with no default, equal buttons for the caller's choices. `Guess`: a model's guess
 * its guard rated low, so the row asks for a typed value and offers the guess beside the box. `Choose`: a proposal
 * with alternatives, one button per value. `Accept`: a proposal taken in one press. `Type`: a value to type. `None`:
 * nothing on this screen. Made and read in memory only, so a `Data.TaggedEnum` (SF-6); branch with `RowAnswer.$match`.
 */
export type RowAnswer = Data.TaggedEnum<{
  readonly Pick: { readonly column: string; readonly choices: ReadonlyArray<Choice> }
  readonly Guess: { readonly column: string; readonly fix: Fix }
  readonly Choose: { readonly fix: Fix; readonly choices: ReadonlyArray<string> }
  readonly Accept: { readonly fix: Fix }
  readonly Type: { readonly column: string }
  readonly None: {}
}>
/** Builds and tells apart a row's own answers. */
export const RowAnswer = Data.taggedEnum<RowAnswer>()

/**
 * The answer a row offers for `problem`: the caller's pick first, then a weak guess (typed, with the guess beside the
 * box), a proposal with alternatives, a proposal alone, and a value to type into the problem's cell.
 */
export const answerOf: {
  (view: RowView): (problem: Problem) => RowAnswer
  (problem: Problem, view: RowView): RowAnswer
} = dual(2, (problem: Problem, view: RowView): RowAnswer => {
  if (ProblemAnswer.guards.pick(problem.answer))
    return RowAnswer.Pick({ column: problem.answer.column, choices: problem.answer.choices })
  const subject = Problem.columnOf(problem)
  // The proposal in the problem's own cell: a row whose problem names no cell has none to offer.
  const proposed = O.map(proposedMark(view, subject), (mark) => mark.fix)
  if (O.isSome(subject) && O.isSome(proposed) && weakGuess(proposed.value))
    return RowAnswer.Guess({ column: subject.value, fix: proposed.value })
  if (O.isSome(proposed))
    return O.match(choicesOf(proposed.value), {
      onNone: () => RowAnswer.Accept({ fix: proposed.value }),
      onSome: (choices) => RowAnswer.Choose({ fix: proposed.value, choices })
    })
  return O.match(subject, {
    onNone: () => RowAnswer.None(),
    onSome: (column) => RowAnswer.Type({ column })
  })
})

/** Whether a fix taken out of force was one made for the person (`undo`) or a proposal they turned down (`reject`). */
export const RevertHow = LiteralKit(["undo", "reject"]).pipe(
  $I.annoteSchema("RevertHow", {
    description: "How a fix left force: undone after it was made, or rejected while it was proposed."
  })
)
export type RevertHow = typeof RevertHow.Type
/** `RevertHow` as it is encoded. */
export declare namespace RevertHow {
  export type Encoded = "undo" | "reject"
}

/** The eleven things a person can do on the review. */
export const ActionType = LiteralKit([
  "accept",
  "acceptGroup",
  "chooseGroup",
  "keep",
  "leaveOut",
  "putBack",
  "edit",
  "revertGroup",
  "revert",
  "undo",
  "redo"
]).pipe($I.annoteSchema("ActionType", { description: "What a person can do on the review" }))

/** The decoded value of `ActionType`. */
export type ActionType = typeof ActionType.Type
/** `ActionType` as it is encoded. */
export declare namespace ActionType {
  export type Encoded =
    | "accept"
    | "acceptGroup"
    | "chooseGroup"
    | "keep"
    | "leaveOut"
    | "putBack"
    | "edit"
    | "revertGroup"
    | "revert"
    | "undo"
    | "redo"
}

const rowIds = S.Array(S.String).pipe(S.annotateKey({ description: "The rows it is done to" }))
const except = S.Array(S.String).pipe(
  S.annotateKey({ description: "Rows of the group the person unticked: left as they are" })
)

/**
 * One thing the person did, by `type`: an object written as it is (`{ type: "keep", rowId }`). Branch with
 * `Action.match`. `chooseGroup` is the person's own value for every row of a group: it accepts where that is the
 * proposed value and types it elsewhere. `revert` takes one fix on one row out of force: a fix made for the person
 * undone, or a proposal rejected. `redo` puts the last step taken back in force again.
 */
export const Action = ActionType.toTaggedUnion("type")({
  accept: { rowIds },
  acceptGroup: { groupId: S.String, except },
  chooseGroup: { groupId: S.String, value: S.String, except },
  keep: { rowId: S.String },
  leaveOut: { rowIds },
  putBack: { rowId: S.String },
  edit: { rowId: S.String, column: S.String, value: S.String },
  revertGroup: { groupId: S.String },
  revert: { rowId: S.String, column: S.String, how: RevertHow },
  undo: {},
  redo: {}
}).pipe($I.annoteSchema("Action", { description: "One thing the person did on the review" }))

/** The decoded value of `Action`. */
export type Action = typeof Action.Type
/** Each case of `Action`, and `Action` as it is encoded. */
export declare namespace Action {
  /** Accept the proposed fix on these rows. */
  export type Accept = Extract<Action, { readonly type: "accept" }>
  /** Accept a group's fix on every row of it but the unticked. */
  export type AcceptGroup = Extract<Action, { readonly type: "acceptGroup" }>
  /** The person's own value for every row of a group but the unticked. */
  export type ChooseGroup = Extract<Action, { readonly type: "chooseGroup" }>
  /** Keep a row over the rows that share its key. */
  export type Keep = Extract<Action, { readonly type: "keep" }>
  /** Leave these rows out. */
  export type LeaveOut = Extract<Action, { readonly type: "leaveOut" }>
  /** Put a left-out row back. */
  export type PutBack = Extract<Action, { readonly type: "putBack" }>
  /** A value the person typed into one cell. */
  export type Edit = Extract<Action, { readonly type: "edit" }>
  /** Take a group's fixes out of force. */
  export type RevertGroup = Extract<Action, { readonly type: "revertGroup" }>
  /** Take one fix on one row out of force. */
  export type Revert = Extract<Action, { readonly type: "revert" }>
  /** Take the last step back. */
  export type Undo = Extract<Action, { readonly type: "undo" }>
  /** Put the last step taken back in force again. */
  export type Redo = Extract<Action, { readonly type: "redo" }>
  export type Encoded =
    | Accept.Encoded
    | AcceptGroup.Encoded
    | ChooseGroup.Encoded
    | Keep.Encoded
    | LeaveOut.Encoded
    | PutBack.Encoded
    | Edit.Encoded
    | RevertGroup.Encoded
    | Revert.Encoded
    | Undo.Encoded
    | Redo.Encoded
  export namespace Accept {
    export interface Encoded {
      readonly type: "accept"
      readonly rowIds: ReadonlyArray<string>
    }
  }
  export namespace AcceptGroup {
    export interface Encoded {
      readonly type: "acceptGroup"
      readonly groupId: string
      readonly except: ReadonlyArray<string>
    }
  }
  export namespace ChooseGroup {
    export interface Encoded {
      readonly type: "chooseGroup"
      readonly groupId: string
      readonly value: string
      readonly except: ReadonlyArray<string>
    }
  }
  export namespace Keep {
    export interface Encoded {
      readonly type: "keep"
      readonly rowId: string
    }
  }
  export namespace LeaveOut {
    export interface Encoded {
      readonly type: "leaveOut"
      readonly rowIds: ReadonlyArray<string>
    }
  }
  export namespace PutBack {
    export interface Encoded {
      readonly type: "putBack"
      readonly rowId: string
    }
  }
  export namespace Edit {
    export interface Encoded {
      readonly type: "edit"
      readonly rowId: string
      readonly column: string
      readonly value: string
    }
  }
  export namespace RevertGroup {
    export interface Encoded {
      readonly type: "revertGroup"
      readonly groupId: string
    }
  }
  export namespace Revert {
    export interface Encoded {
      readonly type: "revert"
      readonly rowId: string
      readonly column: string
      readonly how: RevertHow.Encoded
    }
  }
  export namespace Undo {
    export interface Encoded {
      readonly type: "undo"
    }
  }
  export namespace Redo {
    export interface Encoded {
      readonly type: "redo"
    }
  }
}

/**
 * What one press came to. `Unchanged`: nothing changed, nothing to announce. `Travelled`: an undo or a redo, with the
 * row to return focus to. `Acted`: a decision, with what it wrote. Made and read in memory only, so a
 * `Data.TaggedEnum` (SF-6); branch with `Outcome.$match`.
 */
export type Outcome = Data.TaggedEnum<{
  readonly Unchanged: { readonly state: ReviewState }
  readonly Travelled: {
    readonly state: ReviewState
    /** What to announce ("Undone: 12 fixes accepted"). */
    readonly label: string
    /** The rows whose decision changed. */
    readonly changed: ReadonlyArray<string>
    /** The row to return focus to. */
    readonly focus: O.Option<string>
  }
  readonly Acted: {
    readonly state: ReviewState
    /** What to announce ("12 fixes accepted"). */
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
/** Builds and tells apart what a press came to. */
export const Outcome = Data.taggedEnum<Outcome>()

/** One row a press wrote: what the press did to it, and its whole decision after the press. */
export type Written = { readonly row: string; readonly patch: Patch; readonly decision: RowDecision }

/** What a press wrote: nothing after an undo, a redo or a press that changed nothing. */
export const writtenOf: (outcome: Outcome) => ReadonlyArray<Written> = Outcome.$match({
  Unchanged: () => A.empty(),
  Travelled: () => A.empty(),
  Acted: ({ written }) => written
})

/** What a press announces: empty when nothing changed. */
export const labelOf: (outcome: Outcome) => string = Outcome.$match({
  Unchanged: () => "",
  Travelled: ({ label }) => label,
  Acted: ({ label }) => label
})

/** The rows whose decision a press changed: none when nothing changed. */
export const changedOf: (outcome: Outcome) => ReadonlyArray<string> = Outcome.$match({
  Unchanged: () => A.empty(),
  Travelled: ({ changed }) => changed,
  Acted: ({ changed }) => changed
})

/** The row to return focus to after an undo or a redo; none after any other press. */
export const focusOf: (outcome: Outcome) => O.Option<string> = Outcome.$match({
  Unchanged: () => O.none(),
  Travelled: ({ focus }) => focus,
  Acted: () => O.none()
})

/** Nothing changed: the state as it was, nothing to announce. */
const unchanged = (state: ReviewState): Outcome => Outcome.Unchanged({ state })

type SwapResult = { readonly decisions: HashMap.HashMap<string, RowDecision>; readonly mirror: UndoStep }

/**
 * Takes `step` off one stack and puts its mirror on the other: the rows go back to the decisions `step` holds, and
 * the mirror holds the decisions they had a moment ago, so the opposite press brings them back exactly.
 */
const swap: {
  (step: UndoStep): (decisions: HashMap.HashMap<string, RowDecision>) => SwapResult
  (decisions: HashMap.HashMap<string, RowDecision>, step: UndoStep): SwapResult
} = dual(2, (decisions: HashMap.HashMap<string, RowDecision>, step: UndoStep): SwapResult => {
  const mirror: UndoStep = {
    label: step.label,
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
const TravelWay = LiteralKit(["undo", "redo"]).pipe(
  $I.annoteSchema("TravelWay", { description: "Which way a step of history goes: undo or redo" })
)
type TravelWay = typeof TravelWay.Type

/** An undo or a redo: the last step of one stack taken off and its mirror put on the other. */
const travel: {
  (way: TravelWay): (state: ReviewState) => Outcome
  (state: ReviewState, way: TravelWay): Outcome
} = dual(2, (state: ReviewState, way: TravelWay): Outcome => {
  const from = TravelWay.match(way, { undo: () => state.undo, redo: () => state.redo })
  return O.match(A.last(from), {
    onNone: () => unchanged(state),
    onSome: (step) => {
      const { decisions, mirror } = swap(state.decisions, step)
      return Outcome.Travelled({
        state: TravelWay.match(way, {
          undo: (): ReviewState => ({ decisions, undo: A.dropRight(state.undo, 1), redo: [...state.redo, mirror] }),
          redo: (): ReviewState => ({ decisions, undo: [...state.undo, mirror], redo: A.dropRight(state.redo, 1) })
        }),
        label: `${TravelWay.match(way, { undo: () => "Undone", redo: () => "Redone" })}: ${step.label}`,
        changed: [...HashMap.keys(step.before)],
        focus: step.focus
      })
    }
  })
})

const plural: {
  (one: string, many: string): (n: number) => string
  (n: number, one: string, many: string): string
} = dual(3, (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`)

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
        O.exists(d.viewOf(rival), (view) => !RowView.isAnyOf(["out", "stored"])(view))
    ).length
)

/** What one decision being taken has to hand: the rows as they stand, and the decisions it writes. */
interface Deciding {
  readonly views: ReadonlyArray<RowView>
  readonly viewOf: (rowId: string) => O.Option<RowView>
  readonly decisionOf: (rowId: string) => O.Option<RowDecision>
  readonly has: (rowId: string) => boolean
  /** Writes one row: its decision after the press, and what the press did to it. */
  readonly set: {
    (decision: RowDecision, patch: Patch): (rowId: string) => void
    (rowId: string, decision: RowDecision, patch: Patch): void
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
 * One decision taken: `write` sets the rows it changes and returns the label; the rows' old decisions become the undo
 * step, focused on `focus` or else the first row changed.
 */
const decide: {
  (focus: O.Option<string>, write: (deciding: Deciding) => string): (input: ActInput) => Outcome
  (input: ActInput, focus: O.Option<string>, write: (deciding: Deciding) => string): Outcome
} = dual(3, (input: ActInput, focus: O.Option<string>, write: (deciding: Deciding) => string): Outcome => {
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
  const decisionOf = (rowId: string): O.Option<RowDecision> => HashMap.get(state.decisions, rowId)
  // What the press did to each row it wrote, and the rows in the order it first wrote them.
  const next = MutableHashMap.empty<string, Written>()
  const set: Deciding["set"] = dual(3, (rowId: string, decision: RowDecision, patch: Patch): void => {
    MutableHashMap.set(next, rowId, { row: rowId, decision, patch })
  })
  const accept = (view: RowView): void => {
    if (!RowView.guards.needs(view)) return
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
      Patch.cases.accept.make({ kind: "accept", column: fix.column, lift: wasApplied })
    )
  }
  const label = write({
    views,
    viewOf: (rowId) => MutableHashMap.get(byId, rowId),
    decisionOf,
    has: (rowId) => MutableHashMap.has(byId, rowId),
    set,
    written: () => MutableHashMap.size(next),
    accept
  })
  if (MutableHashMap.isEmpty(next)) return unchanged(state)
  const changes = next.pipe(MutableHashMap.values, A.fromIterable)
  const decisions = HashMap.setMany(
    state.decisions,
    A.map(changes, (change) => [change.row, change.decision] as const)
  )
  const before = HashMap.fromIterable(A.map(changes, ({ row }) => [row, decisionOf(row)] as const))
  const step: UndoStep = { label, before, focus: O.orElse(focus, () => O.map(A.head(changes), (change) => change.row)) }
  // A new decision starts a new future: what was taken back can no longer be redone.
  return Outcome.Acted({
    state: { decisions, undo: [...state.undo, step], redo: [] },
    label,
    changed: A.map(changes, (change) => change.row),
    written: changes
  })
})

/** A fix's column taken out of force on one decision: no longer accepted, and undone. */
const reverting: {
  (column: string): (decision: O.Option<RowDecision>) => RowDecision
  (decision: O.Option<RowDecision>, column: string): RowDecision
} = dual(2, (decision: O.Option<RowDecision>, column: string): RowDecision =>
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

const leaving = (): Patch => Patch.cases.leaveOut.make({ kind: "leaveOut" })
const keeping = (): Patch => Patch.cases.keep.make({ kind: "keep" })

/** Applies one action. Unknown rows and rows the action does not fit are skipped, never guessed at. */
export function act(input: ActInput): Outcome {
  const { state } = input
  return Action.match(input.action, {
    undo: () => travel(state, TravelWay.Enum.undo),
    redo: () => travel(state, TravelWay.Enum.redo),
    accept: ({ rowIds }) =>
      decide(input, O.none(), (d) => {
        for (const rowId of rowIds) {
          O.map(d.viewOf(rowId), d.accept)
        }
        return `${plural(d.written(), "fix", "fixes")} accepted`
      }),
    acceptGroup: ({ groupId, except }) =>
      decide(input, O.none(), (d) => {
        const group = A.findFirst(
          waitingGroups({ kind: O.none(), views: d.views }),
          (candidate) => candidate.id === groupId
        )
        if (O.isNone(group)) return ""
        for (const rowId of group.value.rowIds) {
          if (A.contains(except, rowId)) continue
          O.map(d.viewOf(rowId), d.accept)
        }
        return `${plural(d.written(), "fix", "fixes")} accepted`
      }),
    keep: ({ rowId }) =>
      decide(input, O.some(rowId), (d) => {
        const foundView = O.filter(d.viewOf(rowId), RowView.guards.needs)
        if (O.isNone(foundView)) return ""
        const view = foundView.value
        const rivals = view.problem.rivals
        if (O.isNone(rivals)) return ""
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
        return left === 0 ? "Row kept" : `Row kept, ${plural(left, "other row", "other rows")} left out`
      }),
    chooseGroup: ({ groupId, value, except }) =>
      decide(input, O.none(), (d) => {
        const foundGroup = A.findFirst(
          waitingGroups({ kind: O.none(), views: d.views }),
          (candidate) => candidate.id === groupId
        )
        if (O.isNone(foundGroup)) return ""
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
              Patch.cases.edit.make({ kind: "edit", column, value })
            )
          }
        }
        return `${plural(d.written(), "row", "rows")} set to ${value}`
      }),
    leaveOut: ({ rowIds }) =>
      decide(input, O.none(), (d) => {
        for (const rowId of rowIds) {
          const foundView = d.viewOf(rowId)
          if (O.isNone(foundView)) continue
          const view = foundView.value
          // A row already in the system, or one nothing here can fix, is not imported whatever the person does:
          // there is nothing to leave out.
          if (RowView.isAnyOf(["out", "stored", "cannot"])(view)) continue
          d.set(rowId, leaveOut(d.decisionOf(rowId)), leaving())
        }
        return `${plural(d.written(), "row", "rows")} left out`
      }),
    putBack: ({ rowId }) =>
      decide(input, O.some(rowId), (d) => {
        const decision = d.decisionOf(rowId)
        if (O.isNone(decision) || !isLeftOut(decision.value.place)) return ""
        d.set(
          rowId,
          ReviewDecision.make({ ...decision.value, place: putBack(decision.value.place) }),
          Patch.cases.putBack.make({ kind: "putBack" })
        )
        return "Row put back"
      }),
    edit: ({ rowId, column, value }) =>
      decide(input, O.some(rowId), (d) => {
        const foundView = d.viewOf(rowId)
        if (O.isNone(foundView) || RowView.isAnyOf(["stored", "cannot"])(foundView.value)) return ""
        const decision = d.decisionOf(rowId)
        d.set(
          rowId,
          O.match(decision, {
            onNone: () => ReviewDecision.make({ edits: { [column]: value } }),
            onSome: (decision) => ReviewDecision.make({ ...decision, edits: { ...decision.edits, [column]: value } })
          }),
          Patch.cases.edit.make({ kind: "edit", column, value })
        )
        return "Value changed"
      }),
    revert: ({ rowId, column, how }) =>
      decide(input, O.some(rowId), (d) => {
        const view = d.viewOf(rowId)
        const mark = O.flatMap(view, (view) => R.get(view.marks, column))
        // Only a fix that is in force or waiting, and not a value the person typed themselves.
        if (O.isNone(view) || O.isNone(mark) || isTypedMark(mark.value) || RowView.guards.stored(view.value)) return ""
        d.set(rowId, reverting(d.decisionOf(rowId), column), Patch.cases.revert.make({ kind: "revert", column }))
        return RevertHow.match(how, { undo: () => "Fix undone", reject: () => "Proposal rejected" })
      }),
    revertGroup: ({ groupId }) =>
      decide(input, O.none(), (d) => {
        const foundGroup = A.findFirst(appliedGroups(d.views), (candidate) => candidate.id === groupId)
        if (O.isNone(foundGroup)) return ""
        const group = foundGroup.value
        for (const rowId of group.rowIds) {
          d.set(
            rowId,
            reverting(d.decisionOf(rowId), group.column),
            Patch.cases.revert.make({ kind: "revert", column: group.column })
          )
        }
        return `${plural(d.written(), "fix", "fixes")} undone`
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
 * @example isGroupAct({ type: "leaveOut", rowIds: ["a", "b"] }, 2) // true
 * @example isGroupAct({ type: "keep", rowId: "a" }, 1) // false: the kept row is the one row a keep writes
 */
export const isGroupAct: {
  (rows: number): (action: Action) => boolean
  (action: Action, rows: number): boolean
} = dual(2, (action: Action, rows: number): boolean =>
  Action.match(action, {
    acceptGroup: () => true,
    chooseGroup: () => true,
    revertGroup: () => true,
    accept: () => rows > 1,
    leaveOut: () => rows > 1,
    keep: () => false,
    putBack: () => false,
    edit: () => false,
    revert: () => false,
    undo: () => false,
    redo: () => false
  })
)

/**
 * The rows a press wrote, split by the exact patch each got, in the order the press first wrote each patch. A group
 * read back through its parts equals what `act` wrote only when the split is exact: two rows share a part only when
 * the press did the very same thing to both.
 */
export const partsOf = (written: ReadonlyArray<Pick<Written, "row" | "patch">>): ReadonlyArray<ActPart> => {
  const samePatch = S.toEquivalence(Patch)
  // The distinct patches in the order the press first wrote each: few, however many rows the press wrote.
  const patches = A.dedupeWith(
    A.map(written, (one) => one.patch),
    samePatch
  )
  return A.map(patches, (patch) =>
    ActPart.make(
      {
        patch,
        rows: A.map(
          A.filter(written, (one) => samePatch(one.patch, patch)),
          (one) => one.row
        )
      },
      { disableChecks: true }
    )
  )
}

/**
 * The acts one press hands on, under the step made for it: one `group` act for a press on a group of rows, one `row`
 * act with the row's whole decision for a press on one row, and none for a press that changed nothing, an undo or a
 * redo.
 *
 * @example actsOf({ action, outcome: act({ ...input, action }), step }) // [{ type: "row", step, row, decision, label }]
 */
export const actsOf = (input: {
  readonly action: Action
  readonly outcome: Outcome
  readonly step: Step
}): ReadonlyArray<Act> => {
  const written = writtenOf(input.outcome)
  const label = labelOf(input.outcome)
  if (isGroupAct(input.action, written.length))
    return A.isReadonlyArrayNonEmpty(written) ? [Act.group({ step: input.step, parts: partsOf(written), label })] : []
  return A.map(written, (one) =>
    Act.cases.row.make({ type: "row", step: input.step, row: one.row, decision: one.decision, label })
  )
}

// ---------------------------------------------------------------------------------------------------------------
// The footer
// ---------------------------------------------------------------------------------------------------------------

/** What the footer's one button is, by what pressing it would do. */
export type Primary = Data.TaggedEnum<{
  /** Pressing it imports (or, reopened with nothing to add, closes the import). */
  readonly Import: { readonly label: string }
  /** The label names what stands in the way; pressing the button goes there instead of importing. */
  readonly Blocked: { readonly label: string; readonly columnId: string }
  /** Decisions are open and nothing is ready yet: the button says so and cannot be pressed. */
  readonly Idle: { readonly label: string }
  /** Nothing in the file can be imported, and nothing is left to decide: words stand where the button was. */
  readonly Done: { readonly label: string }
}>
export const Primary = Data.taggedEnum<Primary>()

/**
 * The primary button: a verb, the number that will be written, and the noun. A blocker replaces the label. A button
 * that could do nothing is never offered: with decisions open and nothing ready it is idle, and with nothing to
 * import and nothing to decide it gives way to words saying so (`nothingNew` when every row is already there).
 */
export function primary(input: {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly counts: Counts
  readonly noun: readonly [string, string]
  /** What the button says when nothing is ready and nothing waits for a decision, if that may be confirmed. */
  readonly closing: O.Option<string>
  readonly words: ReviewWords
}): Primary {
  const words = input.words
  return O.match(
    A.findFirst(input.columns, (column) => O.exists(column.match, ColumnMatch.guards.unmatched)),
    {
      onSome: (unmatched) => Primary.Blocked({ label: `Match ${unmatched.label} to import`, columnId: unmatched.id }),
      onNone: () => {
        const { counts } = input
        if (counts.ready === 0) {
          // Reopened to look, with every remaining row left out: there is nothing to add, and the way out is to close.
          if (O.isSome(input.closing) && counts.needs === 0) return Primary.Import({ label: input.closing.value })
          if (counts.needs + counts.blocked > 0) return Primary.Idle({ label: `No ${input.noun[1]} ready yet` })
          return Primary.Done({
            label: counts.total > 0 && counts.stored === counts.total ? words.nothingNew : words.nothingToImport
          })
        }
        return Primary.Import({ label: `Import ${plural(counts.ready, input.noun[0], input.noun[1])}` })
      }
    }
  )
}

/** "Needs you 6, Left out 2": the counts that are not zero, each under the word its tab says. */
const tabTally: {
  (words: ReviewWords): (counts: Counts) => string
  (counts: Counts, words: ReviewWords): string
} = dual(2, (counts: Counts, words: ReviewWords): string =>
  pipe(
    [
      [words.needs, counts.needs],
      [words.cannot, counts.cannot],
      [words.out, counts.out],
      [words.stored, counts.stored]
    ],
    A.filter(([, n]) => n !== 0),
    A.map(([word, n]) => `${word} ${n}`),
    A.join(", ")
  )
)

/** The status line beside the button: what will not be imported, or that everything will. */
export const heldLine = dual<
  (words: ReviewWords) => (counts: Counts) => string,
  (counts: Counts, words: ReviewWords) => string
>(2, (counts, words) => {
  if (counts.total === 0) return ""
  const held = notImported(counts)
  if (held === counts.stored) return counts.stored === 0 ? `All ${counts.total} ${ReviewText.word(words.ready)}` : ""
  // Every row that is not imported is in the number, the ones already there too: it is the download's count.
  return `${held} won't be imported: ${tabTally(counts, words)}`
})

/** The sentence in the confirm step: what will not be written, and why. 25 words at most. */
export function confirmLine(input: {
  readonly counts: Counts
  readonly noun: readonly [string, string]
  readonly words: ReviewWords
}): string {
  const { counts } = input
  const held = notImported(counts)
  return `${plural(held, input.noun[0], input.noun[1])} won't be imported (${tabTally(counts, input.words)}). Your file is not changed.`
}

/** What the caller writes, and what it holds with a reason for each row. */
export function result(input: {
  readonly views: ReadonlyArray<RowView>
  readonly problemKinds: ReadonlyArray<ProblemKind>
  readonly words: ReviewWords
}): ImportResult {
  const kinds = kindsOf(input.problemKinds)
  const ready: Array<ReadyRow> = []
  const held: Array<HeldRow> = []
  for (const view of input.views) {
    if (RowView.guards.ready(view)) {
      const changes = A.getSomes(
        A.map(R.toEntries(view.marks), ([column, mark]) => ImportChange.fromMark(column, mark))
      )
      ready.push(
        ReadyRow.make({
          id: view.row.id,
          line: view.row.line,
          cells: view.written,
          changes,
          kept: O.contains(view.decided, "kept")
        })
      )
    } else {
      const reason = reasonOf({ view, kinds, words: input.words })
      held.push(
        HeldRow.make({
          id: view.row.id,
          line: view.row.line,
          reason,
          decidedBy: RowView.guards.out(view) ? "person" : RowView.guards.stored(view) ? "stored" : "nobody"
        })
      )
    }
  }
  return ImportResult.make({ ready, held })
}

// ---------------------------------------------------------------------------------------------------------------
// Picks with no default, group words, and the caller's own answer on a row
// ---------------------------------------------------------------------------------------------------------------

/** One entry of "Other answers": typing a value, leaving the row out, or the caller's own answer. */
export type OtherAnswer = Data.TaggedEnum<{
  /** Type a value instead of taking the proposal. */
  readonly Type: {}
  readonly LeaveOut: { readonly label: string }
  /** The caller's own answer for the row (`rowAction`). */
  readonly Extra: { readonly label: string }
}>
/** Builds and tells apart the entries of "Other answers". */
export const OtherAnswer = Data.taggedEnum<OtherAnswer>()

/**
 * What "Other answers" holds on a row that needs the person when the caller has an answer of its own for it
 * (`rowAction`): typing a value when the row's own answer is a proposal (typing is the row's own answer when there is
 * none, and a pick has none), leaving the row out, then the caller's answer, each in full. Undefined when the caller
 * has none for this row: the row then shows "Leave out" as any row does.
 */
export function otherAnswers(input: {
  readonly view: RowView
  readonly extra: O.Option<RowAction>
}): O.Option<ReadonlyArray<OtherAnswer>> {
  const { view, extra } = input
  if (!RowView.guards.needs(view) || O.isNone(extra)) return O.none()
  const typing =
    !ProblemAnswer.guards.pick(view.problem.answer) && O.isSome(proposedMark(view, Problem.columnOf(view.problem)))
  return O.some([
    ...(typing ? [OtherAnswer.Type()] : []),
    OtherAnswer.LeaveOut({ label: `Leave row ${rowName(view.row)} out` }),
    OtherAnswer.Extra({ label: extra.value.label })
  ])
}
