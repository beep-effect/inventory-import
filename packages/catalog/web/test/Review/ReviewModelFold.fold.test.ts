/**
 * The review's model holds no "what a row's decision is now": a row's own instance holds only its own acts, and an act
 * on a group of rows is one instance of its own. What a row reads as is a fold, written here: the row's own decision,
 * then the patch of every group in force that names it and came after that decision, oldest first. A group's two texts
 * are its rows split by the exact patch each row got: `patch` is the list of distinct patches as JSON, `rows` the list
 * of row ids that got each one, in the same order. The sentence this file makes true, and must not break: reading a
 * row through its groups equals today's `act` only when a group's rows are split by exactly what each got. The
 * screen's presses are sent as the model's commands (a group act is one DecideGroup.Command, an undo of it one
 * UndoGroup.Command, a redo a new act naming the undone unit's own rows and patches) to the real model in memory,
 * under `Story`, whose instances are read back and folded.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { StoryFailure } from "@alchemy.run/domain/Story"

import { fields } from "@inventory/catalog-contract/values/Field.value"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Part } from "@inventory/catalog-domain/Review/values/Part.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { act } from "@inventory/review/Draft/Act.rules"
import { saved } from "@inventory/review/Draft/DraftStart.rules"
import { fixableBy } from "@inventory/review/Draft/Standing.rules"
import { viewRows } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import type { DecisionFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { Why } from "@inventory/review/Region/values/Why.value"

import { sample } from "../support/files.ts"
import type { How, Instances } from "../support/reviewModelFold.ts"
import {
  GroupUnit,
  Picks,
  RUNS,
  Sent,
  addUp,
  ana,
  dana,
  decoded,
  flagsOf,
  fold,
  liveReview,
  modelSide,
  partsOf,
  patchesFor,
  regionTexts,
  reviewColumns,
  right,
  screenReads,
  verdict,
  walk,
  walkStart
} from "../support/reviewModelFold.ts"
import {
  halfCases,
  onePersonHalves,
  onePersonTally,
  twoPeopleHalves,
  twoPeopleTally,
  walksCase
} from "../support/reviewModelFoldHalves.ts"
import { stage } from "../support/stage.ts"

// ---------------------------------------------------------------------------------------------------------------
// 1. The fold, one example per rule
// ---------------------------------------------------------------------------------------------------------------

const typedSku = ReviewDecision.make({ edits: { sku: "HB-8" } })
const typeUom = (value: string) => Patch.cases.Edit.make({ kind: "Edit", column: "uom", value })
const acceptUom = Patch.cases.Accept.make({ kind: "Accept", column: "uom", lift: false })
const groupOf: {
  (parts: ReadonlyArray<Part>, undoneAt: number): (change: number) => GroupUnit
  (change: number, parts: ReadonlyArray<Part>, undoneAt: number): GroupUnit
} = dual(3, (change: number, parts: ReadonlyArray<Part>, undoneAt: number): GroupUnit =>
  GroupUnit.make({ change, undoneAt, parts })
)

it("the fold: a row's own decision is what it reads as when no group is over it", () => {
  const instances: Instances = { own: { "row-1": { change: 3, decision: typedSku } }, groups: [] }
  expect(flagsOf(fold(instances))).toEqual({ "row-1": { edits: { sku: "HB-8" } } })
})

it("the fold: a group in force over a row applies its patch, to a row with no decision of its own too", () => {
  const instances: Instances = {
    own: { "row-1": { change: 3, decision: typedSku } },
    groups: [groupOf(5, [Part.make({ patch: acceptUom, rows: ["row-1", "row-2"] })], 0)]
  }
  expect(flagsOf(fold(instances))).toEqual({
    "row-1": { accepted: ["uom"], edits: { sku: "HB-8" } },
    "row-2": { accepted: ["uom"] }
  })
})

it("the fold: a group taken back gives no row anything", () => {
  const instances: Instances = {
    own: { "row-1": { change: 3, decision: typedSku } },
    groups: [groupOf(5, [Part.make({ patch: acceptUom, rows: ["row-1", "row-2"] })], 6)]
  }
  expect(flagsOf(fold(instances))).toEqual({ "row-1": { edits: { sku: "HB-8" } } })
})

it("the fold: a row decided after a group keeps its whole decision; the group stays on its other rows", () => {
  const instances: Instances = {
    own: { "row-1": { change: 7, decision: ReviewDecision.make({ edits: { uom: "KG" } }) } },
    groups: [groupOf(5, [Part.make({ patch: typeUom("EA"), rows: ["row-1", "row-2"] })], 0)]
  }
  expect(flagsOf(fold(instances))).toEqual({ "row-1": { edits: { uom: "KG" } }, "row-2": { edits: { uom: "EA" } } })
})

it("the fold: of two groups over a row the later is laid over the earlier, and its undo uncovers the earlier", () => {
  const earlier = groupOf(5, [Part.make({ patch: typeUom("EA"), rows: ["row-1"] })], 0)
  const later = (undoneAt: number) => groupOf(8, [Part.make({ patch: typeUom("KG"), rows: ["row-1"] })], undoneAt)
  // Listed out of order on purpose: the fold orders groups by their number, not by how they are read back.
  expect(flagsOf(fold({ own: {}, groups: [later(0), earlier] }))).toEqual({ "row-1": { edits: { uom: "KG" } } })
  expect(flagsOf(fold({ own: {}, groups: [later(9), earlier] }))).toEqual({ "row-1": { edits: { uom: "EA" } } })
})

// Three distinct fields of an item stand for a row's columns: one with a proposal, one typed in, one a rule fixed. A
// saved decision names only fields, so made-up columns would be refused where the fold saves them.
const [fieldProposed, fieldTyped, fieldApplied] = fields
const why = Why.make({ basis: "the file's other rows" })
const unitFix: {
  (to: string, options: { readonly group?: string }): (column: string) => Fix
  (column: string, to: string, options: { readonly group?: string }): Fix
} = dual(3, (column: string, to: string, { group }: { readonly group?: string }): Fix =>
  Fix.make({ column, to, kind: "unit", confidence: O.none(), group: O.fromNullishOr(group), why })
)
const plainRow: {
  (line: number): (id: string) => ReviewRow
  (id: string, line: number): ReviewRow
} = dual(2, (id: string, line: number): ReviewRow =>
  ReviewRow.make({ id, line, cells: { [fieldProposed]: "x", [fieldTyped]: "x", [fieldApplied]: "x" } })
)
const groupedRow: {
  (line: number, to: string): (id: string) => ReviewRow
  (id: string, line: number, to: string): ReviewRow
} = dual(3, (id: string, line: number, to: string): ReviewRow =>
  ReviewRow.make({
    id,
    line,
    cells: { [fieldProposed]: "x", [fieldTyped]: "x", [fieldApplied]: "x" },
    standing: ReviewRow.standingOf(
      O.some(
        Problem.make({
          kind: "unit",
          answer: { kind: "Fix", column: O.some(fieldProposed), fix: unitFix(fieldProposed, to, { group: "g" }) }
        })
      )
    )
  })
)

it.effect(
  "the fold equals `act` on a group only when the group's rows are split by exactly what each got",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    // One press of "Set all to EA" over a group: row-1 proposed EA (accepted), row-2 proposed KG (EA typed instead).
    const rows = [groupedRow("row-1", 1, "EA"), groupedRow("row-2", 2, "KG")]
    const state: ReviewState = { decisions: HashMap.empty(), undo: [], redo: [] }
    const action: Action = { type: "ChooseGroup", groupId: "g", value: "EA", except: [] }
    const unit = patchesFor({
      views: viewRows({
        columns: reviewColumns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows,
        state
      }),
      decisions: state.decisions,
      action
    })
    const acted = yield* regionTexts(
      saved(
        act({ columns: reviewColumns, recheck: O.none(), fixable: fixableBy([]), rejects: false, rows, state, action })
          .state
      )
    )
    const split = partsOf(unit)
    expect(split.length).toBe(2)
    const one: ReadonlyArray<Part> = A.map(A.take(split, 1), (part) =>
      Struct.assign(part, { rows: A.map(unit, (w) => w.row) })
    )
    const splitByPatch = yield* regionTexts(fold({ own: {}, groups: [groupOf(1, split, 0)] }))
    const onePatch = yield* regionTexts(fold({ own: {}, groups: [groupOf(1, one, 0)] }))
    expect(splitByPatch).toEqual(acted)
    expect(onePatch).not.toEqual(acted)
  })
)

it.effect.prop(
  "a member resumes the same review from a generated stream cursor",
  { picks: Picks, checkpoint: S.Natural },
  Effect.fnUntraced(function* ({ picks, checkpoint }): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const walked = yield* walk(table, {
      picks: A.take(picks, 16),
      people: "Two",
      touching: "Changed",
      checkpoint
    })
    expect(walked.apart).toEqual([])
  }),
  { arbitrary: { runs: 12, seed: 20261130 }, timeout: 240_000 }
)

interface TwoScreenOptions {
  readonly presses: ReadonlyArray<readonly [Actor, Action]>
  readonly how: How
  readonly touching: "Named" | "Changed"
}

interface TwoScreenResult {
  readonly translation: ReadonlyArray<string>
  readonly answered: boolean
  readonly last: ReadonlyArray<string>
  readonly folded: R.ReadonlyRecord<string, DecisionFlags.Encoded>
  readonly groups: ReadonlyArray<GroupUnit>
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Why the translation is what it is: the counterexamples, each in its smallest form
// ---------------------------------------------------------------------------------------------------------------

/** Two people on live screens over hand-made rows: the presses, then the fold of the last reading beside `act`. */
const twoOn: {
  (options: TwoScreenOptions): (rows: ReadonlyArray<ReviewRow>) => Effect.Effect<TwoScreenResult, StoryFailure>
  (rows: ReadonlyArray<ReviewRow>, options: TwoScreenOptions): Effect.Effect<TwoScreenResult, StoryFailure>
} = dual(
  2,
  Effect.fnUntraced(function* (
    rows: ReadonlyArray<ReviewRow>,
    { presses, how, touching }: TwoScreenOptions
  ): Effect.fn.Return<TwoScreenResult, StoryFailure> {
    const side = modelSide({ rows: rows.length, rowIds: A.map(rows, (row) => row.id), first: dana })
    const live = liveReview({ side, rows: () => rows, recheck: O.none(), touching })
    for (const [actor, action] of presses) yield* live.press(actor, { shown: live.look(), action, how })
    const apart = yield* verdict(side, live.expected)
    // The instances read back from the model after the last press, once the story has run: not the test's own record.
    const read = yield* A.last(side.readings).pipe(Effect.fromOption, Effect.orDie)
    const instances = yield* decoded(read)
    return {
      translation: live.apart,
      answered: O.exists(A.last(live.expected), O.isSome),
      last: A.filter(apart, (line) => Str.startsWith(`press ${presses.length - 1},`)(line)),
      // What each row reads as on the model after the last press, and each group act as the model holds it.
      folded: flagsOf(fold(instances)),
      groups: instances.groups
    }
  })
)

it.effect(
  "C1: a redo is the undone unit's own rows and patches; pressing the action again reaches a row it never had",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [plainRow("row-1", 1), plainRow("row-2", 2)]
    const presses: ReadonlyArray<readonly [Actor, Action]> = [
      [ana, { type: "LeaveOut", rowIds: ["row-1"] }],
      // row-1 is out already: Dana's press writes row-2 only.
      [dana, { type: "LeaveOut", rowIds: ["row-1", "row-2"] }],
      [dana, { type: "Undo" }],
      [ana, { type: "Undo" }],
      // `act`'s redo leaves row-2 out again, and row-1 stays in, as Ana put it back.
      [dana, { type: "Redo" }]
    ]
    const again = yield* twoOn(rows, { presses, how: { ...right, redo: "Again" }, touching: walkStart.touching })
    expect(again.last).toEqual([`press 4, row-1: the fold {"out":true}, act {}`])
    const same = yield* twoOn(rows, { presses, how: right, touching: walkStart.touching })
    expect(same.last).toEqual([])
    for (const run of [again, same]) {
      expect(run.answered).toBe(true)
      expect(run.translation).toEqual([])
    }
  })
)

it.effect(
  "a group undone after the first read reveals the row's own decision",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const rows = [plainRow("row-1", 1), plainRow("row-2", 2)]
    const side = modelSide({ rows: table.rows.length, rowIds: A.map(rows, (row) => row.id), first: dana })
    const live = liveReview({ side, rows: () => rows, recheck: O.none(), touching: walkStart.touching })
    yield* live.press(dana, {
      shown: live.look(),
      action: { type: "Edit", rowId: "row-1", column: fieldTyped, value: "KG" },
      how: right
    })
    yield* live.press(ana, { shown: live.look(), action: { type: "LeaveOut", rowIds: ["row-1", "row-2"] }, how: right })
    yield* live.press(ana, { shown: live.look(), action: { type: "Undo" }, how: right })
    const apart = yield* verdict(side, live.expected)
    const replay = yield* Effect.scoped(screenReads({ side, table, pick: 2 }))
    expect(apart).toEqual([])
    expect(replay).toEqual([])
  })
)

// A row decided after the group keeps that person's whole decision, including the group's effect. The
// modeled Review screen sends the undo through its member client and names the row that stayed. The fallback
// region restores the pre-group value, so this case checks the modeled result separately from region parity.
it.effect(
  "row 14 stays whole: a group taken back leaves a row decided since as its decider made it, the group's effect included",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [
      ReviewRow.make({
        id: "row-14",
        line: 14,
        cells: { [fieldProposed]: "x", [fieldTyped]: "x", [fieldApplied]: "x" },
        standing: ReviewRow.standingOf(
          O.some(
            Problem.make({
              kind: "unit",
              answer: { kind: "Fix", column: O.some(fieldProposed), fix: unitFix(fieldProposed, "X", { group: "g" }) }
            })
          )
        )
      })
    ]
    const presses: ReadonlyArray<readonly [Actor, Action]> = [
      [ana, { type: "AcceptGroup", groupId: "g", except: [] }],
      [dana, { type: "Edit", rowId: "row-14", column: fieldTyped, value: "KG" }],
      [ana, { type: "Undo" }]
    ]
    const run = yield* twoOn(rows, { presses, how: right, touching: walkStart.touching })
    // Ana's undo took the group out of force on the model (change 3), and the group's accept stays on row 14,
    // inside the decision Dana made over it.
    expect(A.map(run.groups, (group) => ({ change: group.change, undoneAt: group.undoneAt }))).toEqual([
      { change: 1, undoneAt: 3 }
    ])
    expect(run.folded).toEqual({ "row-14": { accepted: [fieldProposed], edits: R.singleton(fieldTyped, "KG") } })
    // One shared history has no answer: its undo would write Ana's step over Dana's later decision.
    expect(run.answered).toBe(false)
    expect(run.translation).toEqual([])
  })
)

// Dana types in row-1, Ana types over it and takes
// that back: row-1 holds Dana's value again, as Dana's screen shows it, though her screen has neither of Ana's acts.
// Her undo is sent first from that screen and refused `UndoneSince`, naming Ana's undo, with nothing recorded; then
// from a screen that has it, and taken.
it.effect(
  "a row's undo from a screen that has not received an undo on the row is held, and taken once it has",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [groupedRow("row-1", 1, "EA")]
    const side = modelSide({ rows: rows.length, rowIds: A.map(rows, (row) => row.id), first: dana })
    const live = liveReview({ side, rows: () => rows, recheck: O.none(), touching: walkStart.touching })
    yield* live.press(dana, {
      shown: live.look(),
      action: { type: "Edit", rowId: "row-1", column: fieldTyped, value: "KG" },
      how: right
    })
    yield* live.press(ana, {
      shown: live.look(),
      action: { type: "Edit", rowId: "row-1", column: fieldTyped, value: "LB" },
      how: right
    })
    const anas = yield* live.press(ana, { shown: live.look(), action: { type: "Undo" }, how: right })
    const danas = yield* live.press(dana, {
      shown: live.look(),
      action: { type: "Undo" },
      how: { ...right, screen: "BehindAll" }
    })
    // The story asserts the refusal, UndoneSince naming Ana and the change her undo took back, and nothing new on
    // row-1 or the import, before the same undo sent with what the row holds is taken.
    const apart = yield* verdict(side, live.expected)
    expect([anas.undid, danas.undid]).toEqual(["Taken", "Taken"])
    expect(side.reached().behindUndoUndoneSince).toBe(1)
    expect(side.reached().behindUndoNotYourStep).toBe(0)
    const read = yield* A.get(side.readings, 3).pipe(Effect.fromOption, Effect.orDie, Effect.flatMap(decoded))
    expect(flagsOf(fold(read))).toEqual({})
    expect(apart).toEqual([])
  })
)
// Ana's later group covers Dana's row. The model refuses Dana's undo until Ana takes back the group.
// The fallback region applies the undo immediately. The reference leaves the row and Dana's history
// in place on refusal, so the same step can be taken back after the group undo.
it.effect(
  "a row's undo under a later group is refused naming the group, and taken once the group is taken back",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [groupedRow("row-1", 1, "EA"), groupedRow("row-2", 2, "EA")]
    const side = modelSide({ rows: rows.length, rowIds: A.map(rows, (row) => row.id), first: dana })
    const live = liveReview({ side, rows: () => rows, recheck: O.none(), touching: walkStart.touching })
    const changeOf = (sent: Sent): number =>
      Sent.match(sent, { Nothing: () => 0, RowAct: ({ change }) => change, GroupAct: ({ change }) => change })
    // Dana types KG in row-1; Ana then sets the whole group to its proposal, row-1 included.
    const typed = yield* live.press(dana, {
      shown: live.look(),
      action: { type: "Edit", rowId: "row-1", column: fieldTyped, value: "KG" },
      how: right
    })
    const grouped = yield* live.press(ana, {
      shown: live.look(),
      action: { type: "AcceptGroup", groupId: "g", except: [] },
      how: right
    })
    const refused = yield* live.press(dana, { shown: live.look(), action: { type: "Undo" }, how: right })
    const groupUndone = yield* live.press(ana, { shown: live.look(), action: { type: "Undo" }, how: right })
    const taken = yield* live.press(dana, { shown: live.look(), action: { type: "Undo" }, how: right })
    // The story asserts the refusal, GroupedAfter naming Ana's group, and nothing new on row-1 or the import.
    const apart = yield* verdict(side, live.expected)
    expect(changeOf(typed.sent)).toBe(1)
    expect(changeOf(grouped.sent)).toBe(2)
    expect([refused.undid, groupUndone.undid, taken.undid]).toEqual(["GroupedAfter", "Taken", "Taken"])
    const readAt = (press: number) =>
      A.get(side.readings, press).pipe(Effect.fromOption, Effect.orDie, Effect.flatMap(decoded))
    const groupedIn = yield* readAt(1)
    const refusedIn = yield* readAt(2)
    // After the refusal row-1 still reads through Ana's group, Dana's typed value under it, as before the press.
    expect(flagsOf(fold(refusedIn))).toEqual({
      "row-1": { accepted: [fieldProposed], edits: R.singleton(fieldTyped, "KG") },
      "row-2": { accepted: [fieldProposed] }
    })
    expect(flagsOf(fold(refusedIn))).toEqual(flagsOf(fold(groupedIn)))
    // Once the group is taken back, the same undo is taken: row-1 holds nothing, and `act` says the same.
    const takenIn = yield* readAt(4)
    expect(flagsOf(fold(takenIn))).toEqual({})
    assertSome(
      A.get(live.expected, 4).pipe(
        O.flatten,
        O.map(() => true)
      ),
      true
    )
    expect(apart).toEqual([])
    expect(live.apart).toEqual([])
  })
)

it.effect(
  "C2: a covered row's press that changes nothing is no change, so a group's undo takes its effect back, whatever rows are sent",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [
      ReviewRow.make({
        id: "row-1",
        line: 1,
        cells: { [fieldProposed]: "x", [fieldTyped]: "x", [fieldApplied]: "x" },
        applied: [unitFix(fieldApplied, "X", {})],
        standing: ReviewRow.standingOf(
          O.some(
            Problem.make({
              kind: "unit",
              answer: { kind: "Fix", column: O.some(fieldProposed), fix: unitFix(fieldProposed, "X", { group: "g" }) }
            })
          )
        )
      })
    ]
    const presses: ReadonlyArray<readonly [Actor, Action]> = [
      [dana, { type: "Revert", rowId: "row-1", column: fieldApplied, how: "Undo" }],
      [ana, { type: "AcceptGroup", groupId: "g", except: [] }],
      // The applied field is undone already: the press leaves row-1 as it is.
      [dana, { type: "Revert", rowId: "row-1", column: fieldApplied, how: "Undo" }],
      // `act` puts back what Ana's step held: the applied field undone, nothing accepted.
      [ana, { type: "Undo" }]
    ]
    // As C2 was first found: a step counts as naming a row only when it changed it, so Ana's undo has an answer.
    // Dana's second press leaves row-1 reading as it reads through Ana's group: the screen says so (`asItReads`),
    // the model records nothing, and Ana's undo leaves the applied field undone and nothing accepted, as `act`
    // does. Before that answer the model recorded the press as Dana's whole decision, and the fold kept Ana's
    // accept: the proposed field accepted and the applied one undone, where `act` had only the applied one undone.
    const written = yield* twoOn(rows, { presses, how: { ...right, rows: "Written" }, touching: "Changed" })
    expect(written.last).toEqual([])
    const changed = yield* twoOn(rows, { presses, how: right, touching: "Changed" })
    expect(changed.last).toEqual([])
    for (const run of [written, changed]) {
      expect(run.answered).toBe(true)
      expect(run.translation).toEqual([])
    }
  })
)

// ---------------------------------------------------------------------------------------------------------------
// The long properties, each walked in two halves by files of their own
// ---------------------------------------------------------------------------------------------------------------

it("each generated case of a long property is walked by exactly one half, and by either once a walk has failed", () => {
  for (const index of A.range(0, RUNS - 1)) {
    const even = walksCase({ half: "Even", index, failed: false })
    expect(walksCase({ half: "Odd", index, failed: false }), `case ${index}`).toBe(!even)
    expect(walksCase({ half: "Even", index, failed: true }), `case ${index}, shrinking`).toBe(true)
    expect(walksCase({ half: "Odd", index, failed: true }), `case ${index}, shrinking`).toBe(true)
  }
  for (const index of [RUNS, RUNS + 1]) {
    expect(walksCase({ half: "Even", index, failed: false }), `call ${index}`).toBe(true)
    expect(walksCase({ half: "Odd", index, failed: false }), `call ${index}`).toBe(true)
  }
})

it("the two halves of a long property have all its cases, from the shortest to the longest", () => {
  const { Even, Odd } = halfCases
  expect(Even.walked + Odd.walked).toBe(RUNS)
  expect([Math.min(Even.shortest, Odd.shortest), Math.max(Even.longest, Odd.longest)]).toEqual([60, 89])
})

it("one person's two halves add up to what the whole property did", () => {
  expect(addUp(onePersonHalves.Even, onePersonHalves.Odd)).toEqual(onePersonTally)
})

it("two people's two halves add up to what the whole property did", () => {
  expect(addUp(twoPeopleHalves.Even, twoPeopleHalves.Odd)).toEqual(twoPeopleTally)
})
