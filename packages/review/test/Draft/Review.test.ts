import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as Csv from "@beep/csv/Csv"
import { CsvReadOptions } from "@beep/csv/CsvOptions"
import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"

import { Outcome, act, actsOf, changedOf, labelOf, writtenOf } from "@inventory/review/Draft/Act.rules"
import { OtherAnswer, RowAnswer, answerOf, otherAnswers } from "@inventory/review/Draft/Answers.rules"
import { Primary, confirmLine, heldLine, primary, result } from "@inventory/review/Draft/Confirm.rules"
import { appliedGroups, count } from "@inventory/review/Draft/Counts.rules"
import { fromDraft, proposing, restored, saved, toDraft } from "@inventory/review/Draft/DraftStart.rules"
import {
  choiceText,
  choicesOf,
  columnFor,
  groupUse,
  importSummary,
  importSummaryFor,
  pickedChoice,
  readerReasonOf,
  reasonOf,
  rowName,
  shownWith,
  valueText,
  weakGuess,
  whyWordCount
} from "@inventory/review/Draft/DraftWords.rules"
import { visible, waitingGroups } from "@inventory/review/Draft/Groups.rules"
import { heldCsv } from "@inventory/review/Draft/HeldCsv.rules"
import { entries, nextProblem, queue, sections } from "@inventory/review/Draft/Lines.rules"
import { fixableBy, leftOutForKept } from "@inventory/review/Draft/Standing.rules"
import { viewRows } from "@inventory/review/Draft/Standing.rules"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { CellMark } from "@inventory/review/Draft/values/CellMark.value"
import { Entry } from "@inventory/review/Draft/values/Entry.value"
import { GroupPatches } from "@inventory/review/Draft/values/GroupPatches.value"
import { GroupRows } from "@inventory/review/Draft/values/GroupRows.value"
import { Patch } from "@inventory/review/Draft/values/Patch.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { kept as keptPlace } from "@inventory/review/Draft/values/RowPlace.value"
import { RowView } from "@inventory/review/Draft/values/RowView.value"
import { SavedDecisions } from "@inventory/review/Draft/values/SavedDecisions.value"
import { TotalCells, totalCells } from "@inventory/review/Draft/values/TotalCells.value"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { Choice } from "@inventory/review/Region/values/Choice.value"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ProblemAnswer } from "@inventory/review/Region/values/ProblemAnswer.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { Why } from "@inventory/review/Region/values/Why.value"
import {
  columns,
  columnsUnmatched,
  guessedNameKind,
  makeRows,
  problemKinds,
  recheck,
  weakNameRows
} from "@inventory/review/fixtures/fabrication"
import {
  lineColumns,
  lineKinds,
  makeJobs,
  questionRows,
  recheckLine,
  reviewJobs
} from "@inventory/review/fixtures/jobs"

import { RegionControl, regionControls } from "../../src/Region/RegionControls.catalog.ts"

// The gallery's made-up stock file drives these tests: 178 rows, 136 ready, 42 that need the person.
const rows = makeRows({ size: 178 })
const noun = ["item", "items"] as const

const views = (state: ReviewState) =>
  viewRows({ columns, fixable: fixableBy([]), rejects: false, rows, state, recheck: O.some(recheck) })
const run: {
  (action: Action): (state: ReviewState) => Outcome
  (state: ReviewState, action: Action): Outcome
} = dual(2, (state: ReviewState, action: Action): Outcome =>
  act({ columns, fixable: fixableBy([]), rejects: false, rows, state, action, recheck: O.some(recheck) })
)
const after = (...actions: ReadonlyArray<Action>): ReviewState =>
  A.reduce(actions, ReviewState.empty, (state, action) => run(state, action).state)
const firstOf = (kind: string): ReviewRow => {
  const row = A.findFirst(rows, (candidate) =>
    O.exists(ReviewRow.problemOf(candidate), (problem) => problem.kind === kind)
  )
  assertTrue(O.isSome(row), `no ${kind} row in the gallery file`)
  return row.value
}
const viewOf: {
  (rowId: string): (state: ReviewState) => RowView
  (state: ReviewState, rowId: string): RowView
} = dual(2, (state: ReviewState, rowId: string): RowView => {
  const view = A.findFirst(views(state), (candidate) => candidate.row.id === rowId)
  assertTrue(O.isSome(view), `no row ${rowId}`)
  return view.value
})

describe("counts", () => {
  it("opens with 42 needing the person, 136 ready and 17 rule fixes in force", () => {
    const counts = count(views(ReviewState.empty))
    expect([counts.total, counts.needs, counts.ready, counts.out, counts.applied]).toEqual([178, 42, 136, 0, 17])
  })

  it("adds up after every kind of decision: needs + ready + out = total, kinds = needs", () => {
    const unit = firstOf("unit")
    const copy = firstOf("copy")
    const cost = firstOf("cost")
    const states = [
      ReviewState.empty,
      after(Action.cases.Accept.make({ rowIds: [unit.id] })),
      after(
        Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [] }),
        Action.cases.LeaveOut.make({ rowIds: [cost.id] })
      ),
      after(Action.cases.Keep.make({ rowId: copy.id }), Action.cases.RevertGroup.make({ groupId: "unit:case:kg" })),
      after(Action.cases.Edit.make({ rowId: cost.id, column: "cost", value: "$4.10" }), Action.cases.Undo.make({}))
    ]
    for (const state of states) {
      const counts = count(views(state))
      expect(counts.needs + counts.ready + counts.out).toBe(counts.total)
      expect(Num.sumAll([...HashMap.values(counts.kinds)])).toBe(counts.needs)
    }
  })

  it("the button's number is the Ready count, and the held line is everything else", () => {
    const state = after(
      Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [] }),
      Action.cases.LeaveOut.make({ rowIds: [firstOf("cost").id] })
    )
    const counts = count(views(state))
    expect(
      primary({ reader: English.words, closing: O.none(), words: defaultReviewWords, columns, counts, noun })
    ).toEqual(Primary.Import({ label: `Import ${counts.ready} items` }))
    expect(counts.ready).toBe(145)
    // Each count under the word its tab says, so the line and the tabs never disagree.
    expect(heldLine(counts, defaultReviewWords)).toBe("33 won't be imported: Needs a decision 32, Left out 1")
    expect(confirmLine({ reader: English.words, words: defaultReviewWords, counts, noun })).toBe(
      "33 items won't be imported (Needs a decision 32, Left out 1). Your file is not changed."
    )
    expect(result({ words: defaultReviewWords, views: views(state), problemKinds }).ready).toHaveLength(145)
  })

  it("says so when nothing is held", () => {
    const clean = viewRows({
      columns,
      recheck: O.none(),
      fixable: fixableBy([]),
      rejects: false,
      rows: makeRows({ size: 178, clean: true }),
      state: ReviewState.empty
    })
    expect(heldLine(count(clean), defaultReviewWords)).toBe("All 178 ready")
    expect(
      primary({
        reader: English.words,
        closing: O.none(),
        words: defaultReviewWords,
        columns,
        counts: count(clean),
        noun
      }).label
    ).toBe("Import 178 items")
  })
})

it("keeps first-write order and undo focus when a bulk action touches a row twice", () => {
  const first = firstOf("unit")
  const second = firstOf("cost")
  const outcome = run(ReviewState.empty, Action.cases.LeaveOut.make({ rowIds: [first.id, second.id, first.id] }))
  expect(changedOf(outcome)).toEqual([first.id, second.id])
  expect(A.map(writtenOf(outcome), ({ row, patch }) => [row, patch])).toEqual([
    [first.id, Patch.cases.LeaveOut.make({})],
    [second.id, Patch.cases.LeaveOut.make({})]
  ])
  expect(A.head(outcome.state.undo).pipe(O.map((step) => step.focus))).toEqual(O.some(O.some(first.id)))
})

describe("a proposal never overwrites the person's decision", () => {
  it("a group accept skips a row the person typed a value into, and a row they left out", () => {
    const group = A.findFirst(
      waitingGroups({ kind: O.none(), views: views(ReviewState.empty) }),
      (candidate) => candidate.id === "unit:each"
    )
    assertTrue(O.isSome(group), "no group")
    const [typed, left] = group.value.rowIds
    assertDefined(typed)
    assertDefined(left)
    const state = after(
      Action.cases.Edit.make({ rowId: typed, column: "unit", value: "kg" }),
      Action.cases.LeaveOut.make({ rowIds: [left] }),
      Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [] })
    )
    expect(viewOf(state, typed).cells.unit).toBe("kg")
    const typedMark = viewOf(state, typed).marks.unit
    expect(CellMark.guards.Applied(typedMark)).toBe(true)
    expect(typedMark).toMatchObject({ how: { kind: "Typed" }, to: "kg" })
    expect(viewOf(state, left).status).toBe("Out")
    const leftDecision = HashMap.get(state.decisions, left)
    assertTrue(O.isSome(leftDecision), "expected a present test value")
    expect(leftDecision.value.accepted).toEqual([])
    const lastStep = A.last(state.undo)
    assertTrue(O.isSome(lastStep), "expected a present test value")
    expect(lastStep.value.label).toBe("7 fixes accepted")
  })

  it("keeping one copy leaves its twin out, but not a twin the person already gave a new SKU", () => {
    const copy = firstOf("copy")
    const rival = ReviewRow.problemOf(copy).pipe(
      O.flatMap((problem) => problem.rivals),
      O.flatMap(A.head)
    )
    const hasRival = O.isSome(rival)
    assertTrue(hasRival)
    const twin = rival.value
    const pressed = run(ReviewState.empty, Action.cases.Keep.make({ rowId: copy.id }))
    const kept = pressed.state
    expect(viewOf(kept, copy.id).status).toBe("Ready")
    // The keep is the kept row's decision alone: nothing is written on the twin, which the rule leaves out.
    expect(changedOf(pressed)).toEqual([copy.id])
    expect(A.map(writtenOf(pressed), (one) => [one.row, one.patch])).toEqual([[copy.id, { kind: "Keep" }]])
    expect([...HashMap.keys(kept.decisions)]).toEqual([copy.id])
    expect(viewOf(kept, twin).status).toBe("Out")
    // Its reason names the kept row, and the toast counts the rows shown left out for it.
    const reason = `Row ${copy.line} was kept, so this row is left out.`
    expect(RowView.leftOutReasonOf(viewOf(kept, twin))).toEqual(O.some(reason))
    expect(reasonOf({ view: viewOf(kept, twin), kinds: HashMap.empty(), words: defaultReviewWords })).toBe(reason)
    const leftOutFor = A.filter(views(kept), (view) => O.isSome(RowView.leftOutReasonOf(view)))
    expect(labelOf(pressed)).toBe("Row kept, 1 other row left out")
    const spanish = wordsFor(
      Formatters.make(Reader.make({ tag: readerTags.spanish, zone: DateTime.zoneMakeNamedUnsafe("Europe/Madrid") }))
    )
    assertTrue(Outcome.$is("Acted")(pressed))
    expect(spanish.say(regionControls)(pressed.notice)).toBe("Fila conservada, se omitió 1 fila más")
    const keptReason = {
      view: viewOf(kept, twin),
      kinds: HashMap.empty<string, ProblemKind>(),
      words: defaultReviewWords
    }
    expect(readerReasonOf(English.words)(keptReason)).toBe(reason)
    expect(readerReasonOf(spanish)(keptReason)).toBe(
      `La fila ${copy.line} se conservó, por lo que esta fila queda excluida.`
    )
    const twinView = keptReason.view
    assertTrue(RowView.guards.Out(twinView))
    const recorded = '{"value":"A source sentence"}'
    const historical = { ...twinView, keptBy: O.none<string>(), leftOut: O.some(recorded) }
    expect(readerReasonOf(spanish)({ ...keptReason, view: historical })).toBe(recorded)

    const original = '  STOCK,"002"  '
    const manuallyHeld = ReviewRow.make({ id: "manual-omission", line: 999, cells: { name: original } })
    const manualInput = {
      columns,
      rows: [manuallyHeld],
      fixable: fixableBy([]),
      rejects: false,
      recheck: O.none()
    }
    const manual = act({
      ...manualInput,
      state: ReviewState.empty,
      action: Action.cases.LeaveOut.make({ rowIds: [manuallyHeld.id] })
    })
    const [omitted] = viewRows({ ...manualInput, state: manual.state })
    assertDefined(omitted)
    const csv = heldCsv({
      views: [twinView, historical, omitted],
      columns: A.filter(columns, (column) => column.id === "name"),
      problemKinds: [],
      words: defaultReviewWords,
      headings: ["Fila", "Motivo"],
      reader: spanish
    })
    expect(csv).toContain(`"La fila ${copy.line} se conservó, por lo que esta fila queda excluida."`)
    expect(csv).toContain('"{""value"":""A source sentence""}"')
    expect(csv).toContain('999,Ha omitido esta fila.,"  STOCK,""002""  "\r\n')
    expect(leftOutFor.length).toBe(1)
    expect(count(views(kept)).out).toBe(1)
    // There is nothing to put back on a row nobody decided.
    expect(labelOf(run(kept, Action.cases.PutBack.make({ rowId: twin })))).toBe("")
    // It still offers what the same question offered while it asked: the kept row side by side, and a new value
    // for the column the two share, in the question's own words. It is not asked: the row holds no problem.
    const offer = RowView.rivalOf(viewOf(kept, twin))
    expect(RowView.openProblem(viewOf(kept, twin))).toEqual(O.none())
    expect(O.map(offer, (offer) => [offer.rivals, Problem.columnOf(offer), offer.ask])).toEqual(
      O.map(ReviewRow.problemOf(copy), (problem) => [O.some([copy.id]), Problem.columnOf(problem), problem.ask])
    )
    expect(A.filter(views(kept), (view) => O.isSome(RowView.rivalOf(view))).length).toBe(1)
    // A new value typed there makes it its own row again: both rows go in, and undo leaves it out as before.
    const typed = run(kept, Action.cases.Edit.make({ rowId: twin, column: "sku", value: "NEW-2" }))
    expect(labelOf(typed)).toBe("Value changed")
    expect(changedOf(typed)).toEqual([twin])
    expect([viewOf(typed.state, copy.id).status, viewOf(typed.state, twin).status]).toEqual(["Ready", "Ready"])
    expect([RowView.leftOutReasonOf(viewOf(typed.state, twin)), RowView.rivalOf(viewOf(typed.state, twin))]).toEqual([
      O.none(),
      O.none()
    ])
    expect(viewOf(typed.state, twin).cells.sku).toBe("NEW-2")
    expect(count(views(typed.state)).out).toBe(0)
    const untyped = run(typed.state, Action.cases.Undo.make({})).state
    expect([viewOf(untyped, twin).status, RowView.leftOutReasonOf(viewOf(untyped, twin))]).toEqual([
      "Out",
      O.some(reason)
    ])

    const renamed = after(
      Action.cases.Edit.make({ rowId: twin, column: "sku", value: "NEW-1" }),
      Action.cases.Keep.make({ rowId: copy.id })
    )
    expect(viewOf(renamed, twin).status).toBe("Ready")
    expect(viewOf(renamed, twin).cells.sku).toBe("NEW-1")
  })

  it("a twin the person decided on purpose keeps its decision, and both rows wait", () => {
    const copy = firstOf("copy")
    const foundTwin = ReviewRow.problemOf(copy).pipe(
      O.flatMap((problem) => problem.rivals),
      O.flatMap(A.head)
    )
    assertTrue(O.isSome(foundTwin), "Expected a rival of the copy row")
    const twin = foundTwin.value
    // Typed a value on the twin (not the SKU they share), before the keep or after it: it is not left out.
    const edit = Action.cases.Edit.make({ rowId: twin, column: "name", value: "Another name" })
    const keep = Action.cases.Keep.make({ rowId: copy.id })
    for (const order of [
      [edit, keep],
      [keep, edit]
    ]) {
      const state = after(...order)
      expect([viewOf(state, copy.id).status, viewOf(state, twin).status]).toEqual(["Needs", "Needs"])
      expect(count(views(state)).out).toBe(0)
    }
    expect(labelOf(run(after(edit), keep))).toBe("Row kept")
    // Two keeps of one key are a clash on both rows: neither is ready and neither is left out.
    const both = HashMap.fromIterable([
      [copy.id, ReviewDecision.make({ place: keptPlace })],
      [twin, ReviewDecision.make({ place: keptPlace })]
    ])
    const clash = { ...ReviewState.empty, decisions: both }
    expect([viewOf(clash, copy.id).status, viewOf(clash, twin).status]).toEqual(["Needs", "Needs"])
    // An accepted fix is no decision on the row, whenever it was accepted: the twin stays out.
    const accepted = {
      ...ReviewState.empty,
      decisions: HashMap.fromIterable([
        [copy.id, ReviewDecision.make({ place: keptPlace })],
        [twin, ReviewDecision.make({ accepted: ["unit"] })]
      ])
    }
    expect([viewOf(accepted, copy.id).status, viewOf(accepted, twin).status]).toEqual(["Ready", "Out"])
  })

  it("a row the caller's rule leaves out counts as left out, says the caller's sentence and holds no decision", () => {
    const foundReady = A.findFirst(rows, (row) => O.isNone(ReviewRow.problemOf(row)))
    assertTrue(O.isSome(foundReady), "Expected a ready fixture row")
    const ready = foundReady.value
    const sentence = "This row is a copy of row 4, which was kept. It is left out."
    const told = A.map(rows, (row) =>
      row.id === ready.id
        ? ReviewRow.make(
            Struct.assign(row, { standing: { kind: "LeftOut", reason: sentence, problem: O.none() } } as const)
          )
        : row
    )
    const foundView = A.findFirst(
      viewRows({
        columns,
        fixable: fixableBy([]),
        rejects: false,
        rows: told,
        state: ReviewState.empty,
        recheck: O.some(recheck)
      }),
      (candidate) => candidate.row.id === ready.id
    )
    assertTrue(O.isSome(foundView), "Expected the expected row view")
    const view = foundView.value
    expect([view.status, RowView.leftOutReasonOf(view)]).toEqual(["Out", O.some(sentence)])
    // With no rival named, it has nothing to offer but its sentence.
    expect(RowView.rivalOf(view)).toEqual(O.none())
  })

  it("a row the caller's rule leaves out offers the kept row the caller names and a new value, and asks nothing", () => {
    const foundReady = A.findFirst(rows, (row) => O.isNone(ReviewRow.problemOf(row)))
    assertTrue(O.isSome(foundReady), "Expected a ready fixture row")
    const ready = foundReady.value
    const foundKeptRow = A.findFirst(rows, (row) => O.isNone(ReviewRow.problemOf(row)) && row.id !== ready.id)
    assertTrue(O.isSome(foundKeptRow), "Expected a second ready fixture row")
    const keptRow = foundKeptRow.value
    const sentence = `SKU A-1 is also on row ${keptRow.line} with different values. Row ${keptRow.line} was kept, so this row is left out.`
    const offer = Problem.make({
      kind: "copy",
      answer: { kind: "Type", column: "sku" },
      ask: O.some("Type another SKU"),
      rivals: O.some([keptRow.id])
    })
    const told = A.map(rows, (row) =>
      row.id === ready.id
        ? ReviewRow.make(
            Struct.assign(row, { standing: { kind: "LeftOut", reason: sentence, problem: O.some(offer) } } as const)
          )
        : row
    )
    const seen = (state: ReviewState) => {
      const found = A.findFirst(
        viewRows({ columns, fixable: fixableBy([]), rejects: false, rows: told, state, recheck: O.none() }),
        (candidate) => candidate.row.id === ready.id
      )
      assertTrue(O.isSome(found), "Expected the left-out fixture row view")
      return found.value
    }
    const view = seen(ReviewState.empty)
    expect([view.status, RowView.leftOutReasonOf(view), RowView.openProblem(view)]).toEqual([
      "Out",
      O.some(sentence),
      O.none()
    ])
    expect(O.map(RowView.rivalOf(view), (rival) => [rival.rivals, Problem.columnOf(rival), rival.ask])).toEqual(
      O.some([O.some([keptRow.id]), O.some("sku"), O.some("Type another SKU")])
    )
    // The typed value is the row's own decision; whether it is still left out is the caller's to say next.
    const typed = act({
      columns,
      fixable: fixableBy([]),
      rejects: false,
      rows: told,
      state: ReviewState.empty,
      action: Action.cases.Edit.make({ rowId: ready.id, column: "sku", value: "NEW-3" }),
      recheck: O.none()
    })
    expect([labelOf(typed), changedOf(typed)]).toEqual(["Value changed", [ready.id]])
  })

  it("a keep leaves out a rival whose own problem names nobody, and the toast counts the rows left out", () => {
    const [keptRow, other] = A.filter(rows, (row) => O.isNone(ReviewRow.problemOf(row)))
    assertDefined(keptRow)
    assertDefined(other)
    const told = A.map(rows, (row) =>
      row.id === keptRow.id
        ? ReviewRow.make(
            Struct.assign(row, {
              standing: ReviewRow.standingOf(
                O.some(
                  Problem.make({ kind: "copy", answer: { kind: "Type", column: "sku" }, rivals: O.some([other.id]) })
                )
              )
            })
          )
        : row.id === other.id
          ? ReviewRow.make(
              Struct.assign(row, {
                standing: ReviewRow.standingOf(O.some(Problem.make({ kind: "copy", reason: O.some("Name is empty.") })))
              })
            )
          : row
    )
    const pressed = act({
      columns,
      fixable: fixableBy([]),
      rejects: false,
      rows: told,
      state: ReviewState.empty,
      action: Action.cases.Keep.make({ rowId: keptRow.id }),
      recheck: O.none()
    })
    expect(labelOf(pressed)).toBe("Row kept, 1 other row left out")
    const seen = viewRows({
      columns,
      fixable: fixableBy([]),
      rejects: false,
      rows: told,
      state: pressed.state,
      recheck: O.none()
    })
    const foundRival = A.findFirst(seen, (view) => view.row.id === other.id)
    assertTrue(O.isSome(foundRival), "Expected the rival row view")
    const rival = foundRival.value
    expect([rival.status, RowView.leftOutReasonOf(rival)]).toEqual([
      "Out",
      O.some(leftOutForKept(String(keptRow.line)))
    ])
    const foundKept = A.findFirst(seen, (view) => view.row.id === keptRow.id)
    assertTrue(O.isSome(foundKept), "Expected the kept fixture row view")
    expect(foundKept.value.status).toBe("Ready")
  })

  it("a kept row reads Kept only while a row is left out for it", () => {
    const copy = firstOf("copy")
    const foundTwin = ReviewRow.problemOf(copy).pipe(
      O.flatMap((problem) => problem.rivals),
      O.flatMap(A.head)
    )
    assertTrue(O.isSome(foundTwin), "Expected a rival of the copy row")
    const twin = foundTwin.value
    const kept = run(ReviewState.empty, Action.cases.Keep.make({ rowId: copy.id })).state
    expect([viewOf(kept, copy.id).status, RowView.decidedOf(viewOf(kept, copy.id))]).toEqual(["Ready", O.some("Kept")])
    const typed = run(kept, Action.cases.Edit.make({ rowId: twin, column: "sku", value: "NEW-77" })).state
    expect(viewOf(typed, twin).status).not.toBe("Out")
    expect([viewOf(typed, copy.id).status, RowView.decidedOf(viewOf(typed, copy.id))]).toEqual(["Ready", O.none()])
  })

  it("a kept row still waiting names only the rival that still contends", () => {
    const [keptRow, undecided, decided] = A.filter(rows, (row) => O.isNone(ReviewRow.problemOf(row)))
    assertDefined(keptRow)
    assertDefined(undecided)
    assertDefined(decided)
    const clash = (rivals: ReadonlyArray<string>) =>
      O.some(Problem.make({ kind: "copy", answer: { kind: "Type", column: "sku" }, rivals: O.some(rivals) }))
    const told = A.map(rows, (row) =>
      row.id === keptRow.id
        ? ReviewRow.make(Struct.assign(row, { standing: ReviewRow.standingOf(clash([undecided.id, decided.id])) }))
        : row.id === undecided.id
          ? ReviewRow.make(Struct.assign(row, { standing: ReviewRow.standingOf(clash([keptRow.id, decided.id])) }))
          : row.id === decided.id
            ? ReviewRow.make(Struct.assign(row, { standing: ReviewRow.standingOf(clash([keptRow.id, undecided.id])) }))
            : row
    )
    const state = {
      ...ReviewState.empty,
      decisions: HashMap.make(
        [keptRow.id, ReviewDecision.make({ place: keptPlace })],
        [decided.id, ReviewDecision.make({ place: keptPlace })]
      )
    }
    const seen = viewRows({ columns, fixable: fixableBy([]), rejects: false, rows: told, state, recheck: O.none() })
    const foundView = A.findFirst(seen, (candidate) => candidate.row.id === keptRow.id)
    assertTrue(O.isSome(foundView), "Expected the expected row view")
    const view = foundView.value
    expect([view.status, O.flatMap(RowView.openProblem(view), (problem) => problem.rivals)]).toEqual([
      "Needs",
      O.some([decided.id])
    ])
  })

  it("leaving one copy out settles the other without asking again", () => {
    const copy = firstOf("copy")
    const rival = ReviewRow.problemOf(copy).pipe(
      O.flatMap((problem) => problem.rivals),
      O.flatMap(A.head)
    )
    const hasRival = O.isSome(rival)
    assertTrue(hasRival)
    const twin = rival.value
    const state = after(Action.cases.LeaveOut.make({ rowIds: [twin] }))
    expect(viewOf(state, copy.id).status).toBe("Ready")
  })

  it("a typed value is checked again by the caller's rule", () => {
    const cost = firstOf("cost")
    expect(
      viewOf(after(Action.cases.Edit.make({ rowId: cost.id, column: "cost", value: "soon" })), cost.id).status
    ).toBe("Needs")
    expect(
      viewOf(after(Action.cases.Edit.make({ rowId: cost.id, column: "cost", value: "$4.10" })), cost.id).status
    ).toBe("Ready")
  })
})

describe("one undo step per accept", () => {
  it("a group accept is one step, and undo restores every row it touched", () => {
    const accepted = run(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [] }))
    expect(labelOf(accepted)).toBe("9 fixes accepted")
    expect(accepted.state.undo).toHaveLength(1)
    expect(count(views(accepted.state)).needs).toBe(33)
    const undone = run(accepted.state, Action.cases.Undo.make({}))
    expect(undone.state.undo).toHaveLength(0)
    expect(HashMap.size(undone.state.decisions)).toBe(0)
    expect(changedOf(undone)).toHaveLength(9)
    expect(count(views(undone.state)).needs).toBe(42)
  })

  it("undo after keep puts the twin back as well", () => {
    const copy = firstOf("copy")
    const foundTwin = ReviewRow.problemOf(copy).pipe(
      O.flatMap((problem) => problem.rivals),
      O.flatMap(A.head)
    )
    assertTrue(O.isSome(foundTwin), "Expected a rival of the copy row")
    const twin = foundTwin.value
    const undone = run(after(Action.cases.Keep.make({ rowId: copy.id })), Action.cases.Undo.make({}))
    const state = undone.state
    // The keep was one row's decision, so taking it back changes that row alone: the twin reads from its own again.
    expect(changedOf(undone)).toEqual([copy.id])
    expect(HashMap.size(state.decisions)).toBe(0)
    expect([viewOf(state, twin).status, RowView.leftOutReasonOf(viewOf(state, twin))]).toEqual(["Needs", O.none()])
    expect(count(views(state)).needs).toBe(42)
    expect(count(views(state)).out).toBe(0)
  })

  it.effect(
    "a kept row left out and put back is kept again, and its twin is left out for it again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const copy = firstOf("copy")
      const twin = yield* ReviewRow.problemOf(copy).pipe(
        O.flatMap((problem) => problem.rivals),
        O.flatMap(A.head),
        Effect.fromOption
      )
      const out = after(Action.cases.Keep.make({ rowId: copy.id }), Action.cases.LeaveOut.make({ rowIds: [copy.id] }))
      // Leaving the kept row out settles its twin, which goes in.
      expect([viewOf(out, copy.id).status, viewOf(out, twin).status]).toEqual(["Out", "Ready"])
      const back = run(out, Action.cases.PutBack.make({ rowId: copy.id })).state
      expect([viewOf(back, copy.id).status, RowView.decidedOf(viewOf(back, copy.id))]).toEqual([
        "Ready",
        O.some("Kept")
      ])
      expect(viewOf(back, twin).status).toBe("Out")
    })
  )

  it("an action that fits no row adds no step", () => {
    const ready = A.findFirst(rows, (row) => O.isNone(ReviewRow.problemOf(row)))
    assertTrue(O.isSome(ready), "no ready row")
    expect(run(ReviewState.empty, Action.cases.Accept.make({ rowIds: [ready.value.id] })).state).toBe(ReviewState.empty)
    expect(labelOf(run(ReviewState.empty, Action.cases.Undo.make({})))).toBe("")
  })
})

describe("a press as the act it hands on", () => {
  const step = "step-1"
  const acts: {
    (action: Action): (state: ReviewState) => ReadonlyArray<Act>
    (state: ReviewState, action: Action): ReadonlyArray<Act>
  } = dual(2, (state: ReviewState, action: Action): ReadonlyArray<Act> =>
    actsOf({ action, outcome: run(state, action), step })
  )
  const only: {
    (action: Action): (state: ReviewState) => Act
    (state: ReviewState, action: Action): Act
  } = dual(2, (state: ReviewState, action: Action): Act => {
    const made = acts(state, action)
    expect(made).toHaveLength(1)
    const act = made[0]
    assertDefined(act)
    return act
  })

  it("says for every row it wrote what it did to it and the row's whole decision after it", () => {
    const outcome = run(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [] }))
    expect(
      A.sort(
        A.map(writtenOf(outcome), (one) => one.row),
        Str.Order
      )
    ).toEqual(A.sort(changedOf(outcome), Str.Order))
    for (const one of writtenOf(outcome))
      expect(HashMap.get(outcome.state.decisions, one.row)).toEqual(O.some(one.decision))
  })

  it("a keep is one row act, the kept row's, whatever copies the rule then leaves out", () => {
    const copy = firstOf("copy")
    const act = only(ReviewState.empty, Action.cases.Keep.make({ rowId: copy.id }))
    assertTrue(Act.guards.Row(act))
    expect(act.step).toBe(step)
    expect(act.row).toBe(copy.id)
    expect(act.decision).toEqual(ReviewDecision.make({ place: keptPlace }))
    expect(act.label).toBe("Row kept, 1 other row left out")
  })

  it("a group typed to a new value has one edit patch and group accept respects exclusions", () => {
    const foundGroup = A.findFirst(
      waitingGroups({ views: views(ReviewState.empty), kind: O.none() }),
      (candidate) => candidate.id === "unit:each"
    )
    assertTrue(O.isSome(foundGroup), "Expected the unit:each waiting group")
    const group = foundGroup.value
    const typed = only(ReviewState.empty, Action.cases.ChooseGroup.make({ groupId: group.id, value: "kg", except: [] }))
    assertTrue(Act.guards.Group(typed))
    expect(typed.parts).toEqual([{ patch: { kind: "Edit", column: "unit", value: "kg" }, rows: group.rowIds }])
    const [left, ...taken] = group.rowIds
    assertDefined(left)
    const without = only(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: group.id, except: [left] }))
    assertTrue(Act.guards.Group(without))
    expect(without.count).toBe(taken.length)
    expect(A.flatMap(without.parts, (part) => part.rows)).toEqual(taken)
  })

  it("a group choice preserves an unticked row and records only the selected rows", () => {
    const group = A.findFirst(
      waitingGroups({ views: views(ReviewState.empty), kind: O.none() }),
      (group) => group.id === "unit:each"
    )
    assertTrue(O.isSome(group))
    const [excluded, ...selected] = group.value.rowIds
    assertDefined(excluded)
    const action = Action.cases.ChooseGroup.make({ groupId: group.value.id, value: "kg", except: [excluded] })
    const outcome = run(ReviewState.empty, action)
    const excludedView = viewOf(outcome.state, excluded)
    expect(HashMap.get(outcome.state.decisions, excluded)).toEqual(O.none())
    expect(excludedView.cells.unit).toBe(excludedView.original.unit)
    expect(excludedView.status).toBe("Needs")
    const [made] = actsOf({ action, outcome, step })
    assertDefined(made)
    assertTrue(Act.guards.Group(made))
    expect(made.parts).toEqual([{ patch: { kind: "Edit", column: "unit", value: "kg" }, rows: selected }])
    const undo = outcome.state.undo[0]
    assertDefined(undo)
    expect(undo.before.pipe(HashMap.keys, A.fromIterable, A.sort(Str.Order))).toEqual(A.sort(selected, Str.Order))
  })

  it("a press on one row is one row act, and on several rows one group act", () => {
    const [first, second] = A.map(
      A.filter(views(ReviewState.empty), (view) => view.status === "Ready"),
      (view) => view.row.id
    )
    assertDefined(first)
    assertDefined(second)
    const one = only(ReviewState.empty, Action.cases.LeaveOut.make({ rowIds: [first] }))
    assertTrue(Act.guards.Row(one))
    expect(one.row).toBe(first)
    expect(HashMap.get(after(Action.cases.LeaveOut.make({ rowIds: [first] })).decisions, first)).toEqual(
      O.some(one.decision)
    )
    const both = only(ReviewState.empty, Action.cases.LeaveOut.make({ rowIds: [first, second] }))
    assertTrue(Act.guards.Group(both))
    expect(both.parts).toEqual([{ patch: { kind: "LeaveOut" }, rows: [first, second] }])

    const back = only(
      after(Action.cases.LeaveOut.make({ rowIds: [first] })),
      Action.cases.PutBack.make({ rowId: first })
    )
    assertTrue(Act.guards.Row(back))
  })

  it("a group taken back is one group act even of one row, and its accept again lifts the undone fix", () => {
    const groupId = "unit:singleton"
    const fix = Fix.make({
      kind: "unit",
      column: "unit",
      to: "pcs",
      group: O.some(groupId),
      confidence: O.some("High"),
      why: Why.make({ basis: "The file uses pcs." })
    })
    const row = ReviewRow.make({ id: "one", line: 2, cells: { unit: "ea" }, applied: [fix] })
    const input = { columns, fixable: fixableBy([]), rejects: false, rows: [row], recheck: O.none() }
    const action = Action.cases.RevertGroup.make({ groupId })
    const reverted = act({ ...input, state: ReviewState.empty, action })
    const made = actsOf({ action, outcome: reverted, step })
    expect(made).toEqual([
      {
        type: "Group",
        count: 1,
        label: labelOf(reverted),
        notice: O.some(RegionControl.cases.ActionFixesUndone.make({ count: 1 })),
        step,
        parts: [{ patch: { kind: "Revert", column: "unit" }, rows: [row.id] }]
      }
    ])
    const again = act({ ...input, state: reverted.state, action: Action.cases.Accept.make({ rowIds: [row.id] }) })
    expect(A.map(writtenOf(again), (one) => one.patch)).toEqual([{ kind: "Accept", column: "unit", lift: true }])
  })

  it("an undo, a redo and a press that changes nothing hand on no act", () => {
    const decided = after(Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [] }))
    expect(acts(decided, Action.cases.Undo.make({}))).toEqual([])
    expect(acts(run(decided, Action.cases.Undo.make({})).state, Action.cases.Redo.make({}))).toEqual([])
    expect(acts(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: "no such group", except: [] }))).toEqual([])
    expect(acts(ReviewState.empty, Action.cases.PutBack.make({ rowId: firstOf("copy").id }))).toEqual([])
  })

  it.effect(
    "a group's two texts read back as its patches and the rows that got each",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const foundGroup = A.findFirst(
        waitingGroups({ views: views(ReviewState.empty), kind: O.none() }),
        (candidate) => candidate.id === "unit:each"
      )
      assertTrue(O.isSome(foundGroup), "Expected the unit:each waiting group")
      const group = foundGroup.value
      const act = only(ReviewState.empty, Action.cases.ChooseGroup.make({ groupId: group.id, value: "kg", except: [] }))
      assertTrue(Act.guards.Group(act))
      const patch = yield* GroupPatches.encodeEffect(A.map(act.parts, (part) => part.patch))
      const named = yield* GroupRows.encodeEffect(A.map(act.parts, (part) => part.rows))
      expect(patch).toBe('[{"kind":"Edit","column":"unit","value":"kg"}]')
      const patches = yield* GroupPatches.decodeEffect(patch)
      const rowsOfEach = yield* GroupRows.decodeEffect(named)
      expect(patches).toEqual(A.map(act.parts, (part) => part.patch))
      expect(rowsOfEach).toEqual(A.map(act.parts, (part) => part.rows))
      expect(Patch.is({ kind: "Accept", column: "unit" })).toBe(false)
    })
  )
})

describe("groups", () => {
  it("a group holds one change only, with a count per spelling", () => {
    const groups = waitingGroups({ views: views(ReviewState.empty), kind: O.some("unit") })
    expect(A.map(groups, (group) => [group.id, group.rowIds.length, group.by])).toEqual([
      ["unit:each", 9, O.some("Rule")],
      ["unit:length", 3, O.some("Model")]
    ])
    const firstGroup = A.head(groups)
    assertTrue(O.isSome(firstGroup), "expected a present test value")
    expect(firstGroup.value.variants).toEqual([
      { from: "ea", count: 6 },
      { from: "each", count: 3 }
    ])
  })

  it("accepting a group touches only its rows", () => {
    const before = views(ReviewState.empty)
    const outcome = run(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: "unit:length", except: [] }))
    const now = views(outcome.state)
    const moved = A.filter(now, (view, index) => {
      const previous = before[index]
      assertDefined(previous)
      return view.status !== previous.status
    })
    expect(
      A.map(moved, (view) =>
        ReviewRow.problemOf(view.row).pipe(
          O.flatMap((problem) => Problem.fixOf(problem)),
          O.flatMap((fix) => fix.group)
        )
      )
    ).toEqual([O.some("unit:length"), O.some("unit:length"), O.some("unit:length")])
    expect(waitingGroups({ views: now, kind: O.some("unit") })).toHaveLength(1)
  })

  it("undoing a group of rule fixes turns its rows back into proposals, and accepting restores them", () => {
    const reverted = run(ReviewState.empty, Action.cases.RevertGroup.make({ groupId: "unit:case:kg" }))
    expect(labelOf(reverted)).toBe("8 fixes undone")
    const counts = count(views(reverted.state))
    expect([counts.needs, counts.ready, counts.applied]).toEqual([50, 128, 9])
    const again = run(reverted.state, Action.cases.AcceptGroup.make({ groupId: "unit:case:kg", except: [] }))
    // Taken back by the person, they count as the person's decisions, not as the rule's.
    expect(count(views(again.state)).applied).toBe(9)
    expect(A.filter(views(again.state), (view) => O.contains(RowView.decidedOf(view), "Accepted"))).toHaveLength(8)
    expect(count(views(again.state)).ready).toBe(136)
    expect(appliedGroups(views(again.state))).toHaveLength(2)
  })
})

describe("the import button and the queue", () => {
  it("names the blocker when a column has no match", () => {
    const counts = count(
      viewRows({
        columns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows: makeRows({ size: 178, withoutUnit: true }),
        state: ReviewState.empty
      })
    )
    expect(
      primary({
        reader: English.words,
        closing: O.none(),
        words: defaultReviewWords,
        columns: columnsUnmatched,
        counts,
        noun
      })
    ).toEqual(Primary.Blocked({ label: "Match Unit to import", columnId: "unit" }))
  })

  it("moves to the next undecided row and wraps round", () => {
    const list = visible({ kind: O.none(), views: views(ReviewState.empty), filter: "All" })
    const first = nextProblem({ afterId: O.none(), back: false, list })
    const second = nextProblem({ back: false, list, afterId: first })
    expect(first).not.toEqual(second)
    expect(nextProblem({ list, afterId: second, back: true })).toEqual(first)
    const needs = visible({ kind: O.none(), views: views(ReviewState.empty), filter: "Needs" })
    expect(nextProblem({ back: false, list: needs, afterId: O.map(A.last(needs), (view) => view.row.id) })).toEqual(
      O.map(A.head(needs), (view) => view.row.id)
    )
  })

  it("a problem kind narrows Needs you only", () => {
    const all = views(ReviewState.empty)
    expect(visible({ views: all, filter: "Needs", kind: O.some("cost") })).toHaveLength(9)
    expect(visible({ views: all, filter: "Ready", kind: O.some("cost") })).toHaveLength(136)
  })

  it("every answer to Why? in the gallery is 25 words or fewer", () => {
    const longest = A.reduce(rows, 0, (most, row) =>
      Math.max(
        most,
        ...A.map(
          [...A.getSomes([O.flatMap(ReviewRow.problemOf(row), (problem) => Problem.fixOf(problem))]), ...row.applied],
          (fix) => whyWordCount(fix.why)
        )
      )
    )
    expect(longest).toBeLessThanOrEqual(25)
    expect(longest).toBeGreaterThan(0)
  })

  it("scales: 5,000 rows keep the same proportions", () => {
    const counts = count(
      viewRows({
        columns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows: makeRows({ size: 5000 }),
        state: ReviewState.empty
      })
    )
    expect(counts.needs + counts.ready).toBe(5000)
    expect(counts.needs).toBeGreaterThan(1100)
  })
})

describe("what the table and the phone show", () => {
  it("marks why a ready row is ready: fixed by a rule, or decided by the person", () => {
    const unit = firstOf("unit")
    const copy = firstOf("copy")
    const cost = firstOf("cost")
    const state = after(
      Action.cases.Accept.make({ rowIds: [unit.id] }),
      Action.cases.Keep.make({ rowId: copy.id }),
      Action.cases.Edit.make({ rowId: cost.id, column: "cost", value: "$4.10" })
    )
    expect(RowView.decidedOf(viewOf(state, unit.id))).toEqual(O.some("Accepted"))
    expect(RowView.decidedOf(viewOf(state, copy.id))).toEqual(O.some("Kept"))
    expect(RowView.decidedOf(viewOf(state, cost.id))).toEqual(O.some("Edited"))
    expect(A.filter(views(state), (view) => O.contains(RowView.decidedOf(view), "Auto"))).toHaveLength(17)
    expect(visible({ kind: O.none(), views: views(state), filter: "Auto" })).toHaveLength(17)
  })

  it("puts each group's heading directly above its rows, and only its rows", () => {
    const all = views(ReviewState.empty)
    const list = visible({ views: all, filter: "Needs", kind: O.some("unit") })
    const lines = entries({ applied: false, list, groups: waitingGroups({ views: all, kind: O.some("unit") }) })
    expect(
      A.join(
        A.map(lines, (line) => (Entry.guards.Group(line) ? line.group.id : "row")),
        " "
      )
    ).toBe(A.join(["unit:each", ...A.makeBy(9, () => "row"), "unit:length", "row", "row", "row"], " "))
    expect(entries({ applied: false, list, groups: [] })).toHaveLength(12)
  })

  it("keeps group order and puts an overlapping row under its last group", () => {
    const all = views(ReviewState.empty)
    const list = visible({ views: all, filter: "Needs", kind: O.some("unit") })
    const [first, second, overlap, unowned] = list
    const [group] = waitingGroups({ views: all, kind: O.some("unit") })
    assertDefined(first)
    assertDefined(second)
    assertDefined(overlap)
    assertDefined(unowned)
    assertDefined(group)
    const lines = entries({
      applied: false,
      list: [unowned, first, overlap, second],
      groups: [
        { ...group, id: "first", rowIds: [first.row.id, overlap.row.id] },
        { ...group, id: "empty", rowIds: [] },
        { ...group, id: "last", rowIds: [second.row.id, overlap.row.id] }
      ]
    })
    expect(
      A.map(
        lines,
        Entry.match({
          Group: ({ group }) => group.id,
          Row: ({ view }) => view.row.id,
          Kind: () => "kind",
          Rest: () => "rest"
        })
      )
    ).toEqual(["first", first.row.id, "empty", "last", overlap.row.id, second.row.id, unowned.row.id])
  })

  it("a low-confidence guess is a question with choices, and choosing for a group is one undo step", () => {
    const group = A.findFirst(
      waitingGroups({ kind: O.none(), views: views(ReviewState.empty) }),
      (candidate) => candidate.id === "unit:length"
    )
    assertTrue(O.isSome(group), "no group")
    expect(choicesOf(group.value)).toEqual(O.some(["m", "pcs"]))
    expect(group.value.why.basis).toMatch(/^\d+ other Bar rows in this file use m; 0 use pcs\.$/)
    const each = A.findFirst(
      waitingGroups({ kind: O.none(), views: views(ReviewState.empty) }),
      (candidate) => candidate.id === "unit:each"
    )
    assertTrue(O.isSome(each), "expected a present test value")
    expect(choicesOf(each.value)).toEqual(O.none())

    const chosen = run(
      ReviewState.empty,
      Action.cases.ChooseGroup.make({ groupId: "unit:length", value: "pcs", except: [] })
    )
    expect(labelOf(chosen)).toBe("3 rows set to pcs")
    expect(chosen.state.undo).toHaveLength(1)
    const firstRow = group.value.rowIds[0]
    assertDefined(firstRow)
    const row = viewOf(chosen.state, firstRow)
    expect([row.status, row.cells.unit, RowView.decidedOf(row)]).toEqual(["Ready", "pcs", O.some("Edited")])
    const proposed = run(
      ReviewState.empty,
      Action.cases.ChooseGroup.make({ groupId: "unit:length", value: "m", except: [] })
    )
    expect(RowView.decidedOf(viewOf(proposed.state, firstRow))).toEqual(O.some("Accepted"))
  })

  it("the phone asks each thing once: a group is one decision until the person splits it", () => {
    const all = views(ReviewState.empty)
    const decisions = queue({ blocked: false, views: all, split: HashSet.empty() })
    expect(decisions).toHaveLength(2 + 30)
    expect(A.map(A.take(decisions, 2), (entry) => entry.type)).toEqual(["Group", "Group"])
    const split = queue({ blocked: false, views: all, split: HashSet.make("unit:length") })
    expect(split).toHaveLength(1 + 33)
  })
})

it("names the explicit reason, fix evidence, kind help and kind label in that order", () => {
  const kind = ProblemKind.make({ id: "spelling", label: "Spelling", tone: "Decision", fixable: true })
  const helpful = ProblemKind.make(Struct.assign(kind, { help: O.some("Use the file's standard spelling.") }))
  const fix = Fix.make({
    column: "name",
    to: "Washer",
    kind: kind.id,
    confidence: O.some("High"),
    why: Why.make({ basis: "Seven rows use Washer." })
  })
  for (const [reason, basis, currentKind, expected] of [
    ["The name has a typo.", fix.why.basis, helpful, "The name has a typo."],
    ["", fix.why.basis, helpful, "Seven rows use Washer."],
    ["", "", helpful, "Use the file's standard spelling."],
    ["", "", kind, "Spelling"]
  ] as const) {
    const problem = Problem.make({
      kind: currentKind.id,
      reason: O.some(reason),
      answer: { kind: "Fix", column: O.none(), fix: Fix.make(Struct.assign(fix, { why: Why.make({ basis }) })) }
    })
    const row = ReviewRow.make({
      id: "washer",
      line: 2,
      cells: { name: "Washre" },
      standing: ReviewRow.standingOf(O.some(problem))
    })
    const [view] = viewRows({
      columns,
      rows: [row],
      state: ReviewState.empty,
      recheck: O.none(),
      fixable: fixableBy([currentKind]),
      rejects: false
    })
    assertDefined(view)
    expect(reasonOf({ view, kinds: HashMap.make([currentKind.id, currentKind]), words: defaultReviewWords })).toBe(
      expected
    )
  }
})

describe("blocked rows", () => {
  const hard = ProblemKind.make({ id: "hard", label: "Unavailable", tone: "Blocker", fixable: false })
  const asks = Problem.make({ kind: "ask", answer: { kind: "Type", column: "name" } })
  const blocks = Problem.make({ kind: "block", answer: { kind: "Type", column: "name" }, tone: O.some("Blocker") })
  const fixture = [
    ReviewRow.make({ id: "ready", line: 2, cells: { name: "Ready" } }),
    ReviewRow.make({ id: "ask", line: 3, cells: {}, standing: ReviewRow.standingOf(O.some(asks)) }),
    ReviewRow.make({ id: "block", line: 4, cells: {}, standing: ReviewRow.standingOf(O.some(blocks)) }),
    ReviewRow.make({
      id: "hard",
      line: 5,
      cells: {},
      standing: ReviewRow.standingOf(Problem.makeOption({ kind: hard.id }))
    })
  ]
  const input = { rows: fixture, columns, fixable: fixableBy([hard]), rejects: false, recheck: O.some(() => O.none()) }

  it("counts both blockers under Cannot import while only the fixable one takes an answer", () => {
    const all = viewRows({ ...input, state: ReviewState.empty })
    expect(count(all)).toMatchObject({ total: 4, ready: 1, needs: 1, cannot: 2, blocked: 1, out: 0, stored: 0 })
    expect(A.map(visible({ views: all, kind: O.none(), filter: "Cannot" }), (view) => view.row.id)).toEqual([
      "block",
      "hard"
    ])
    const blocked = queue({ views: all, split: [], blocked: true })
    expect(
      A.map(
        A.filter(blocked, (entry) => entry.type === "Row"),
        (entry) => entry.view.row.id
      )
    ).toEqual(["block"])
    const fixed = act({
      ...input,
      state: ReviewState.empty,
      action: Action.cases.Edit.make({ rowId: "block", column: "name", value: "Valid" })
    })
    expect(count(viewRows({ ...input, state: fixed.state }))).toMatchObject({ ready: 2, cannot: 1, blocked: 0 })
    for (const action of [
      Action.cases.Edit.make({ rowId: "hard", column: "name", value: "Valid" }),
      Action.cases.LeaveOut.make({ rowIds: ["hard"] })
    ]) {
      const outcome = act({ ...input, state: ReviewState.empty, action })
      expect(outcome.state.decisions).toEqual(ReviewState.empty.decisions)
      expect(actsOf({ action, outcome, step: "hard-blocker" })).toEqual([])
    }
  })

  it("excludes a fixable blocker from a proposal group and its bulk accept", () => {
    const fix = Fix.make({
      column: "name",
      to: "Fixed",
      kind: "ask",
      group: O.some("name:fixed"),
      confidence: O.some("High"),
      why: Why.make({ basis: "The file uses this spelling." })
    })
    const rows = [
      ReviewRow.make({
        id: "blocked",
        line: 2,
        cells: {},
        standing: ReviewRow.standingOf(
          O.some(Problem.make(Struct.assign(blocks, { answer: { kind: "Fix", column: O.some("name"), fix } } as const)))
        )
      }),
      ReviewRow.make({
        id: "pending",
        line: 3,
        cells: {},
        standing: ReviewRow.standingOf(
          O.some(Problem.make(Struct.assign(asks, { answer: { kind: "Fix", column: O.some("name"), fix } } as const)))
        )
      })
    ]
    const review = { ...input, rows, state: ReviewState.empty }
    const views = viewRows(review)
    expect(A.map(views, (view) => [view.status, RowView.guards.Needs(view) && view.blocked])).toEqual([
      ["Needs", true],
      ["Needs", false]
    ])
    const groups = waitingGroups({ views, kind: O.none() })
    expect(A.map(groups, (group) => [group.id, group.rowIds])).toEqual([["name:fixed", ["pending"]]])

    const taken = act({ ...review, action: Action.cases.AcceptGroup.make({ groupId: "name:fixed", except: [] }) })
    expect(A.map(writtenOf(taken), (write) => write.row)).toEqual(["pending"])
    const remaining = visible({ views: viewRows({ ...review, state: taken.state }), kind: O.none(), filter: "Cannot" })
    expect(A.map(remaining, (view) => view.row.id)).toEqual(["blocked"])
  })

  it("gives the exact footer variant and label when no rows are ready", () => {
    const cases = [
      { row: fixture[1], closing: O.none(), expected: Primary.Idle({ label: "No items ready yet" }) },
      { row: fixture[2], closing: O.none(), expected: Primary.Idle({ label: "No items ready yet" }) },
      { row: fixture[3], closing: O.some("Close review"), expected: Primary.Import({ label: "Close review" }) },
      {
        row: ReviewRow.make({ id: "stored", line: 2, cells: {}, standing: { kind: "Stored" } }),
        closing: O.none(),
        expected: Primary.Done({ label: defaultReviewWords.nothingNew })
      },
      {
        row: ReviewRow.make({
          id: "out",
          line: 2,
          cells: {},
          standing: { kind: "LeftOut", reason: "Left out by a rule", problem: O.none() }
        }),
        closing: O.none(),
        expected: Primary.Done({ label: defaultReviewWords.nothingToImport })
      }
    ]
    for (const { row, closing, expected } of cases) {
      assertDefined(row)
      const counts = count(viewRows({ ...input, rows: [row], state: ReviewState.empty }))
      expect(primary({ reader: English.words, columns, counts, noun, words: defaultReviewWords, closing })).toEqual(
        expected
      )
    }
  })
})

describe("the first screen and the confirm step", () => {
  it("opens grouped by problem kind: kinds with a fix to take are open, the others are one line", () => {
    const all = views(ReviewState.empty)
    const lines = sections({
      list: visible({ kind: O.none(), views: all, filter: "Needs" }),
      groups: waitingGroups({ kind: O.none(), views: all }),
      problemKinds,
      collapsed: dual(2, (_kind: ProblemKind, hasGroups: boolean): boolean => !hasGroups)
    })
    expect(
      A.map(A.filter(lines, Entry.guards.Kind), (line) =>
        Entry.guards.Kind(line) ? `${line.kind.id} ${line.rowIds.length} ${line.collapsed}` : ""
      )
    ).toEqual(["unit 12 false", "cost 9 true", "copy 8 true", "below 7 true", "name 6 true"])
    expect(A.filter(lines, Entry.guards.Row)).toHaveLength(12)
    expect(A.filter(lines, Entry.guards.Group)).toHaveLength(2)
  })

  it("a group accept leaves out the rows the person unticked", () => {
    const group = A.findFirst(
      waitingGroups({ kind: O.none(), views: views(ReviewState.empty) }),
      (candidate) => candidate.id === "unit:each"
    )
    assertTrue(O.isSome(group), "no group")
    const unticked = group.value.rowIds[0]
    assertDefined(unticked)
    const outcome = run(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [unticked] }))
    expect(labelOf(outcome)).toBe("8 fixes accepted")
    expect(viewOf(outcome.state, unticked).status).toBe("Needs")
  })

  it("the file of held rows has a reason on every line", () => {
    const state = after(
      Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [] }),
      Action.cases.LeaveOut.make({ rowIds: [firstOf("cost").id] })
    )
    const read = Csv.parseResult(
      heldCsv({ words: defaultReviewWords, views: views(state), columns, problemKinds }),
      CsvReadOptions.default
    )
    assertTrue(Result.isSuccess(read))
    const records = read.success.table.records
    expect(records).toHaveLength(1 + 33)
    expect(records[0]).toEqual([
      "Row",
      "Reason",
      "Item",
      "SKU",
      "Category",
      "Unit",
      "On hand",
      "Reorder at",
      "Cost",
      "Supplier",
      "Bin",
      "Lead time"
    ])
    for (const record of A.drop(records, 1)) {
      const reason = record[1]
      assertDefined(reason)
      expect(reason).not.toBe("")
    }
  })
})

it("assigns each ready row to its exact confirm-summary bucket and excludes held rows", () => {
  const decided = views(ReviewState.empty)
  const ready = A.findFirst(decided, RowView.guards.Ready)
  const held = A.findFirst(decided, RowView.guards.Needs)
  assertTrue(O.isSome(ready))
  assertTrue(O.isSome(held))
  const unchanged = { ...ready.value, decided: O.none() }
  const summary = importSummary([
    { ...ready.value, decided: O.some("Accepted") },
    ...A.replicate({ ...ready.value, decided: O.some("Kept" as const) }, 2),
    ...A.replicate({ ...ready.value, decided: O.some("Edited" as const) }, 3),
    ...A.replicate({ ...ready.value, decided: O.some("Auto" as const) }, 4),
    ...A.replicate(unchanged, 5),
    // A row that still needs the person is never counted, whatever it was given before.
    held.value
  ])
  expect(summary).toEqual([
    { label: "With a fix you accepted", count: 1 },
    { label: "Kept over a row with the same key", count: 2 },
    { label: "With a value you typed or chose", count: 3 },
    { label: "Fixed by a rule", count: 4 },
    { label: "Unchanged from the file", count: 5 }
  ])
})

it("words secondary controls and the confirm summary for the reader without rewriting imported text", () => {
  const reader = wordsFor(
    Formatters.make(Reader.make({ tag: readerTags.preview, zone: DateTime.zoneMakeNamedUnsafe("Europe/Madrid") }))
  )
  const say = reader.say(regionControls)
  const english = English.words.say(regionControls)
  const c = RegionControl.cases
  const field = "Internal Notes"
  const match = c.FileColumnFor.make({ field })
  expect(english(match)).toBe("File column for Internal Notes")
  expect(say(match)).not.toBe(english(match))
  expect(say(match)).toContain(field)
  for (const control of [c.ViewColumns.make({}), c.HeightCompact.make({}), c.DecisionKeys.make({})]) {
    expect(say(control)).not.toBe(english(control))
  }

  const decided = views(ReviewState.empty)
  const original = importSummary(decided)
  const preview = importSummaryFor(reader)(decided)
  expect(preview.length).toBeGreaterThan(0)
  expect(A.map(preview, (line) => line.count)).toEqual(A.map(original, (line) => line.count))
  expect(A.map(preview, (line) => line.label)).not.toEqual(A.map(original, (line) => line.label))
})

it("the import result marks the row kept over its twin, and no other", () => {
  const copy = firstOf("copy")
  const written = result({
    views: views(after(Action.cases.Keep.make({ rowId: copy.id }))),
    problemKinds,
    words: defaultReviewWords
  })
  expect(
    A.map(
      A.filter(written.ready, (row) => row.kept),
      (row) => row.id
    )
  ).toEqual([copy.id])
})

it("names a row by its supplied label or its decimal line number", () => {
  expect(rowName({ line: 8, label: O.some("8 · Feb") })).toBe("8 · Feb")
  expect(rowName({ line: 8, label: O.none() })).toBe("8")
})

it("exports each held row with its own reason and leaves ready rows out", () => {
  const ready = ReviewRow.make({ id: "ready", line: 2, cells: { name: "Ready" } })
  const held = ReviewRow.make({
    id: "held",
    line: 3,
    label: O.some("3, February"),
    cells: { name: 'Hex, "large"' },
    standing: ReviewRow.standingOf(Problem.makeOption({ kind: "input", reason: O.some("Type a name") }))
  })
  const other = ReviewRow.make({
    id: "other",
    line: 4,
    cells: { name: "Other" },
    standing: ReviewRow.standingOf(Problem.makeOption({ kind: "input", reason: O.some("Check the name") }))
  })
  const columns = [ReviewColumn.make({ id: "name", label: "Name", display: identity })]
  const makeViews = (rows: ReadonlyArray<ReviewRow>) =>
    viewRows({ columns, rows, fixable: fixableBy([]), rejects: false, recheck: O.none(), state: ReviewState.empty })
  const options = { columns, problemKinds: [], words: defaultReviewWords }
  expect(heldCsv({ ...options, views: makeViews([ready]) })).toBe("\ufeffRow,Reason,Name\r\n")
  expect(heldCsv({ ...options, views: makeViews([held, ready, other]) })).toBe(
    '\ufeffRow,Reason,Name\r\n"3, February",Type a name,"Hex, ""large"""\r\n4,Check the name,Other\r\n'
  )
})

it("uses the first choice position and falls back when its label or target is absent", () => {
  const fix = {
    column: "unit",
    to: "pcs",
    why: { alternatives: ["kg", "kg", "m"], labels: ["Each", "Kilograms", "Duplicate"], targets: ["unit", "mass"] }
  }
  expect(valueText(fix, "kg")).toBe("Kilograms")
  expect(columnFor(fix, "kg")).toBe("mass")
  expect(valueText(fix, "m")).toBe("m")
  expect(columnFor(fix, "m")).toBe("unit")
  expect(valueText(fix, "unknown")).toBe("unknown")
  expect(columnFor(fix, "unknown")).toBe("unit")
})

it("quotes the held reason in one CSV field and uses the original cell", () => {
  const heldRow = ReviewRow.make({ id: "held", line: 2, cells: { name: "Original" } })
  const ready = ReviewRow.make({ id: "ready", line: 3, cells: { name: "Ready" } })
  const input = {
    columns: [ReviewColumn.make({ id: "name", label: "Name", display: identity })],
    rows: [heldRow, ready],
    fixable: fixableBy([]),
    rejects: false,
    recheck: O.some(() => Problem.makeOption({ kind: "input", reason: O.some('Read, "this"\nagain') }))
  }
  const outcome = act({
    ...input,
    state: ReviewState.empty,
    action: Action.cases.Edit.make({ rowId: heldRow.id, column: "name", value: "Edited" })
  })
  expect(
    heldCsv({
      columns: input.columns,
      views: viewRows({ ...input, state: outcome.state }),
      problemKinds: [],
      words: defaultReviewWords
    })
  ).toBe('\ufeffRow,Reason,Name\r\n2,"Read, ""this""\nagain",Original\r\n')
})

it("undoes an applied rule fix, rejects a proposal in apply mode, and protects a typed value", () => {
  const fix = Fix.make({
    column: "unit",
    to: "pcs",
    kind: "unit",
    by: O.some("Rule"),
    confidence: O.some("High"),
    why: Why.make({ basis: "The stock list uses pcs." })
  })
  const applied = ReviewRow.make({ id: "applied", line: 2, cells: { unit: "ea" }, applied: [fix] })
  const offered = ReviewRow.make({
    id: "offered",
    line: 3,
    cells: { unit: "ea" },
    standing: ReviewRow.standingOf(
      Problem.makeOption({ kind: "unit", answer: { kind: "Fix", column: O.some("unit"), fix: fix } })
    )
  })
  for (const scenario of [
    { row: applied, rejects: false, how: "Undo", label: "Fix undone", proposal: O.some(fix) },
    { row: offered, rejects: true, how: "Reject", label: "Proposal rejected", proposal: O.none() }
  ] satisfies ReadonlyArray<{
    readonly row: ReviewRow
    readonly rejects: boolean
    readonly how: "Undo" | "Reject"
    readonly label: string
    readonly proposal: O.Option<Fix>
  }>) {
    const input = {
      columns,
      rows: [scenario.row],
      fixable: fixableBy([]),
      rejects: scenario.rejects,
      recheck: O.none()
    }
    const action = Action.cases.Revert.make({ rowId: scenario.row.id, column: "unit", how: scenario.how })
    const outcome = act({ ...input, state: ReviewState.empty, action })
    expect(labelOf(outcome)).toBe(scenario.label)
    const [view] = viewRows({ ...input, state: outcome.state })
    assertDefined(view)
    expect(view.cells.unit).toBe("ea")
    expect(O.flatMap(RowView.openProblem(view), Problem.fixOf)).toEqual(scenario.proposal)
    expect(actsOf({ action, outcome, step: "revert-one" })).toEqual([
      Act.cases.Row.make({
        step: "revert-one",
        row: scenario.row.id,
        decision: ReviewDecision.make({ reverted: ["unit"] }),
        label: scenario.label,
        notice: O.some(
          (scenario.how === "Undo"
            ? RegionControl.cases.ActionFixUndone
            : RegionControl.cases.ActionProposalRejected
          ).make({})
        )
      })
    ])
    const typed = act({
      ...input,
      state: ReviewState.empty,
      action: Action.cases.Edit.make({ rowId: scenario.row.id, column: "unit", value: "hand typed" })
    })
    const retry = act({ ...input, state: typed.state, action })
    expect(retry.state).toBe(typed.state)
    expect(writtenOf(retry)).toEqual([])
  }
})

it("keeps the primary label and column when an alternative repeats its value", () => {
  const fix = Fix.make({
    column: "isActive",
    to: "false",
    kind: "date",
    confidence: O.some("Low"),
    why: Why.make({
      basis: "The active flag conflicts with the date.",
      alternatives: ["", "false"],
      labels: ["Mark inactive", "Clear the date", "Duplicate"],
      targets: ["isActive", "discontinuedOn", "duplicate"]
    })
  })
  expect(choicesOf(fix)).toEqual(O.some(["false", "", "false"]))
  expect(valueText(fix, "false")).toBe("Mark inactive")
  expect(columnFor(fix, "false")).toBe("isActive")
})

it("routes a group's cross-column choice to the destination in the patch, decision and recheck", () => {
  const fix = Fix.make({
    column: "isActive",
    to: "false",
    kind: "date",
    confidence: O.some("High"),
    group: O.some("active-date"),
    why: Why.make({
      basis: "The active flag conflicts with the date.",
      alternatives: [""],
      targets: ["isActive", "discontinuedOn"]
    })
  })
  const row = ReviewRow.make({
    id: "item",
    line: 2,
    cells: { isActive: "true", discontinuedOn: "2026-03-01" },
    standing: ReviewRow.standingOf(
      Problem.makeOption({ kind: "date", answer: { kind: "Fix", column: O.some("isActive"), fix: fix } })
    )
  })
  const input = {
    columns: [
      ReviewColumn.make({ id: "isActive", label: "Active", display: identity }),
      ReviewColumn.make({ id: "discontinuedOn", label: "Discontinued on", display: identity })
    ],
    rows: [row],
    fixable: fixableBy([]),
    rejects: false,
    recheck: O.some(({ cells }: { readonly cells: Readonly<Record<string, string>> }) => {
      expect(cells).toEqual({ isActive: "true", discontinuedOn: "" })
      return O.none()
    })
  }
  const action = Action.cases.ChooseGroup.make({ groupId: "active-date", value: "", except: [] })
  const outcome = act({ ...input, state: ReviewState.empty, action })
  expect(A.map(writtenOf(outcome), (write) => write.patch)).toEqual([
    Patch.cases.Edit.make({ column: "discontinuedOn", value: "" })
  ])
  expect(O.map(HashMap.get(outcome.state.decisions, row.id), (decision) => decision.edits)).toEqual(
    O.some({ discontinuedOn: "" })
  )
  expect(A.map(viewRows({ ...input, state: outcome.state }), (view) => view.status)).toEqual(["Ready"])
})

describe("the approved standards", () => {
  it("asks first by default: the rules' own fixes wait as proposals, and the counts still add up", () => {
    const start = proposing(rows)
    const counts = count(views(start))
    expect([counts.needs, counts.ready, counts.out, counts.applied]).toEqual([59, 119, 0, 0])
    const lines = sections({
      list: visible({ kind: O.none(), views: views(start), filter: "Needs" }),
      groups: waitingGroups({ kind: O.none(), views: views(start) }),
      problemKinds,
      collapsed: dual(2, (_kind: ProblemKind, _hasGroups: boolean): boolean => false)
    })
    const safe = A.flatMap(lines, (line) => (Entry.guards.Kind(line) ? line.safe : []))
    expect(safe).toHaveLength(17)
    const taken = run(start, Action.cases.Accept.make({ rowIds: safe }))
    expect(labelOf(taken)).toBe("17 fixes accepted")
    expect(taken.state.undo).toHaveLength(1)
    const now = count(views(taken.state))
    expect([now.needs, now.ready, now.out, now.applied]).toEqual([42, 136, 0, 0])
    expect(A.filter(views(taken.state), (view) => O.contains(RowView.decidedOf(view), "Accepted"))).toHaveLength(17)
    // "apply" mode is the empty state: the same 17 are in force on arrival and marked as the rule's.
    expect(A.filter(views(ReviewState.empty), (view) => O.contains(RowView.decidedOf(view), "Auto"))).toHaveLength(17)
  })

  it("the import result says who decided each change, with the basis and confidence of a fix", () => {
    const unit = firstOf("unit")
    const cost = firstOf("cost")
    const out = firstOf("below")
    const state = after(
      Action.cases.Accept.make({ rowIds: [unit.id] }),
      Action.cases.Edit.make({ rowId: cost.id, column: "cost", value: "$4.10" }),
      Action.cases.LeaveOut.make({ rowIds: [out.id] })
    )
    const outcome = result({ words: defaultReviewWords, views: views(state), problemKinds })
    const changesOf = (rowId: string) => A.flatMap(outcome.ready, (row) => (row.id === rowId ? row.changes : []))
    expect(changesOf(unit.id)).toEqual([
      {
        column: "unit",
        from: unit.cells.unit,
        to: "pcs",
        source: "Rule",
        decidedBy: "Person",
        how: "AcceptedProposal",
        basis: ReviewRow.problemOf(unit).pipe(
          O.flatMap((problem) => Problem.fixOf(problem)),
          O.map((fix) => fix.why.basis)
        ),
        confidence: O.some("High")
      }
    ])
    expect(changesOf(cost.id)).toEqual([
      {
        column: "cost",
        from: "",
        to: "$4.10",
        source: "Person",
        decidedBy: "Person",
        how: "Typed",
        basis: O.none(),
        confidence: O.none()
      }
    ])
    const byRule = A.filter(
      A.flatMap(outcome.ready, (row) => row.changes),
      (change) => change.decidedBy === "Rule"
    )
    const auto = A.findFirst(rows, (row) => A.isReadonlyArrayNonEmpty(row.applied))
    assertTrue(O.isSome(auto))
    const [fix] = auto.value.applied
    assertDefined(fix)
    expect(changesOf(auto.value.id)).toEqual([
      {
        column: fix.column,
        from: auto.value.cells[fix.column],
        to: fix.to,
        source: "Rule",
        decidedBy: "Rule",
        how: "AppliedByRule",
        basis: O.some(fix.why.basis),
        confidence: fix.confidence
      }
    ])
    const unchanged = A.findFirst(views(state), (view) => view.status === "Ready" && O.isNone(view.decided))
    assertTrue(O.isSome(unchanged))
    expect(changesOf(unchanged.value.row.id)).toEqual([])
    expect(byRule).toHaveLength(17)
    expect(A.every(byRule, (change) => change.how === "AppliedByRule" && O.isSome(change.basis))).toBe(true)
    expect(A.filter(outcome.held, (row) => row.decidedBy === "Person")).toHaveLength(1)
    expect(A.filter(outcome.held, (row) => row.decidedBy === "Nobody")).toHaveLength(39)
  })

  it.effect(
    "decisions survive a refresh: saved as plain data, through JSON, restored to the same screen state",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = firstOf("copy")
      const state = A.reduce(
        [
          Action.cases.AcceptGroup.make({ groupId: "unit:each", except: [] }),
          Action.cases.Keep.make({ rowId: copy.id }),
          Action.cases.Edit.make({ rowId: firstOf("cost").id, column: "cost", value: "$4.10" }),
          Action.cases.LeaveOut.make({ rowIds: [firstOf("below").id] })
        ] satisfies ReadonlyArray<Action>,
        proposing(rows),
        (before, action) => run(before, action).state
      )
      const text = yield* SavedDecisions.FromJson.encodeEffect(saved(state))
      expect(typeof text).toBe("string")
      const decoded = yield* SavedDecisions.FromJson.decodeEffect(text)
      const back = restored(decoded)
      const shape = (given: ReviewState) =>
        A.map(views(given), (view) => [
          view.row.id,
          view.status,
          RowView.decidedOf(view),
          O.map(RowView.openProblem(view), (problem) => problem.kind),
          view.cells
        ])
      expect(shape(back)).toEqual(shape(state))
      expect(count(views(back))).toEqual(count(views(state)))
      expect(back.undo).toHaveLength(0)
    })
  )
})

// The gallery's jobs with their lines (records with a parent): 9 lines need the person, on 8 of 24 jobs.
describe("records with a parent: label, choices, rowAction, and undo across views", () => {
  const jobs = makeJobs()
  const lines = questionRows(jobs, [])
  const lineViews = (state: ReviewState) =>
    viewRows({
      columns: lineColumns,
      fixable: fixableBy([]),
      rejects: false,
      rows: lines,
      state,
      recheck: O.some(recheckLine)
    })
  const lineRun: {
    (action: Action): (state: ReviewState) => Outcome
    (state: ReviewState, action: Action): Outcome
  } = dual(2, (state: ReviewState, action: Action): Outcome =>
    act({
      columns: lineColumns,
      fixable: fixableBy([]),
      rejects: false,
      rows: lines,
      state,
      action,
      recheck: O.some(recheckLine)
    })
  )
  const lineOf = (kind: string): ReviewRow => {
    const row = A.findFirst(lines, (candidate) =>
      O.exists(ReviewRow.problemOf(candidate), (problem) => problem.kind === kind)
    )
    assertTrue(O.isSome(row), `no ${kind} line in the gallery's jobs`)
    return row.value
  }
  const lineView: {
    (rowId: string): (state: ReviewState) => RowView
    (state: ReviewState, rowId: string): RowView
  } = dual(2, (state: ReviewState, rowId: string): RowView => {
    const view = A.findFirst(lineViews(state), (candidate) => candidate.row.id === rowId)
    assertTrue(O.isSome(view), `no line ${rowId}`)
    return view.value
  })
  const extra = { label: "Leave job J-2045 out", onSelect: () => undefined }

  it("the sample has three kinds of question on its lines", () => {
    expect(lines).toHaveLength(9)
    expect(
      A.map(
        lineKinds,
        (kind) =>
          A.filter(lines, (row) => O.exists(ReviewRow.problemOf(row), (problem) => problem.kind === kind.id)).length
      )
    ).toEqual([3, 3, 3])
  })

  it("label: a group whose rows end in different values is named by its label, and each row takes its own value", () => {
    const group = A.findFirst(
      waitingGroups({ kind: O.none(), views: lineViews(ReviewState.empty) }),
      (found) => found.id === "qty:comma"
    )
    assertTrue(O.isSome(group), "no comma group")
    expect([group.value.heading, group.value.rowIds.length]).toEqual([
      { kind: "Labelled", label: "a decimal point" },
      3
    ])
    expect(groupUse({ group: group.value, n: 3, ticks: true })).toBe("Use a decimal point for the 3 ticked")
    // Where each row keeps its own answers (`rowAction`) there is no tick: the button acts on all of them.
    expect(groupUse({ group: group.value, n: 3, ticks: false })).toBe("Use a decimal point for all 3")
    const unit = A.findFirst(
      waitingGroups({ kind: O.none(), views: views(ReviewState.empty) }),
      (found) => found.id === "unit:each"
    )
    assertTrue(O.isSome(unit), "no unit group")
    expect(groupUse({ group: unit.value, n: 9, ticks: true })).toBe("Use pcs for the 9 ticked")

    const taken = lineRun(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: "qty:comma", except: [] }))
    expect(taken.state.undo).toHaveLength(1)
    expect(A.map(group.value.rowIds, (rowId) => lineView(taken.state, rowId).cells.qty)).toEqual([
      "1.5",
      "2.25",
      "0.75"
    ])
    // One value typed for the whole group is that value on every row: accepted where it is the row's own proposal.
    const chosen = lineRun(
      ReviewState.empty,
      Action.cases.ChooseGroup.make({ groupId: "qty:comma", value: "1.5", except: [] })
    )
    expect(
      A.map(group.value.rowIds, (rowId) => {
        const view = lineView(chosen.state, rowId)
        const decided = RowView.decidedOf(view)
        assertTrue(O.isSome(decided), "a chosen value has a decision")
        return `${view.cells.qty} ${decided.value}`
      })
    ).toEqual(["1.5 Accepted", "1.5 Edited", "1.5 Edited"])
  })

  it.effect(
    "hands on separate accept and edit patches for a mixed decimal-comma group",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const action = Action.cases.ChooseGroup.make({ groupId: "qty:comma", value: "1.5", except: [] })
      const outcome = lineRun(ReviewState.empty, action)
      const [picked, ...edited] = A.map(
        A.filter(lines, (row) => O.exists(ReviewRow.problemOf(row), (problem) => problem.kind === "comma")),
        (row) => row.id
      )
      assertDefined(picked)
      expect(edited).toHaveLength(2)
      const acts = actsOf({ action, outcome, step: "decimal-comma" })
      expect(acts).toHaveLength(1)
      const group = acts[0]
      assertTrue(Act.guards.Group(group), "Expected one group act")
      expect(group.count).toBe(3)
      const encoded = yield* Act.encodeEffect(group)
      const decoded = yield* Act.decodeEffect(encoded)
      expect(decoded).toEqual(group)
      const patchText = yield* GroupPatches.encodeEffect(A.map(group.parts, (part) => part.patch))
      const rowText = yield* GroupRows.encodeEffect(A.map(group.parts, (part) => part.rows))
      const patches = yield* GroupPatches.decodeEffect(patchText)
      const rowIds = yield* GroupRows.decodeEffect(rowText)
      expect(patches).toEqual([
        Patch.cases.Accept.make({ column: "qty", lift: false }),
        Patch.cases.Edit.make({ column: "qty", value: "1.5" })
      ])
      expect(rowIds).toEqual([[picked], edited])
    })
  )

  it("choices: nothing is proposed or picked for the person, and a pick is the person's own value", () => {
    const unit = lineOf("unit")
    const before = lineView(ReviewState.empty, unit.id)
    expect([before.status, before.cells.unit, before.marks.unit]).toEqual(["Needs", "length", undefined])
    expect(HashMap.size(proposing(lines).decisions)).toBe(0)
    // A pick is never one of the group decisions, so it is never the screen's one filled button.
    expect(
      A.some(waitingGroups({ kind: O.none(), views: lineViews(ReviewState.empty) }), (group) =>
        A.contains(group.rowIds, unit.id)
      )
    ).toBe(false)
    const picked = lineRun(ReviewState.empty, Action.cases.Edit.make({ rowId: unit.id, column: "unit", value: "pcs" }))
    const after = lineView(picked.state, unit.id)
    expect([
      after.status,
      after.cells.unit,
      RowView.decidedOf(after),
      O.map(pickedChoice(after), (choice) => choice.value)
    ]).toEqual(["Ready", "pcs", O.some("Edited"), O.some("pcs")])
    const change = A.findFirst(
      result({ words: defaultReviewWords, views: lineViews(picked.state), problemKinds: lineKinds }).ready,
      (row) => row.id === unit.id
    )
    assertTrue(O.isSome(change), "expected a present test value")
    expect(change.value.changes).toEqual([
      {
        column: "unit",
        from: "length",
        to: "pcs",
        source: "Person",
        decidedBy: "Person",
        how: "Typed",
        basis: O.none(),
        confidence: O.none()
      }
    ])
    // A typed value that is not one of the choices is an edit, not a pick.
    const typed = lineRun(ReviewState.empty, Action.cases.Edit.make({ rowId: unit.id, column: "unit", value: "kg" }))
    expect(pickedChoice(lineView(typed.state, unit.id))).toEqual(O.none())
  })

  it("uses one direct choice and preserves the pick prompt for every choice count", () => {
    const first = Choice.make({ value: "1", label: "One" })
    const second = Choice.make({ value: "2", label: "Two" })
    // A pick with no choices is refused (answer 8, `EmptyValues.test.ts`).
    for (const choices of [O.none(), O.some([first]), O.some([first, second])]) {
      for (const [ask, prompt] of [
        [O.none(), "Choose"],
        [O.some("Pick a number"), "Pick a number"],
        [O.some(""), ""]
      ] as const) {
        const answer = O.match(choices, {
          onNone: (): ProblemAnswer => ({ kind: "None" }),
          onSome: (choices): ProblemAnswer => ({ kind: "Pick", column: "n", choices })
        })
        const problem = Problem.make({ kind: "test", answer, ask })
        expect(Problem.singleChoice(problem)).toEqual(
          O.exists(choices, (all) => all.length === 1) ? O.some(first) : O.none()
        )
        expect(Problem.pickPrompt(problem)).toBe(prompt)
      }
    }
  })

  it("a suggested choice says so in words, with its reason, and is the only thing that marks it", () => {
    const picked = O.flatMap(ReviewRow.problemOf(lineOf("unit")), (problem) => Problem.choicesOf(problem))
    const hasChoices = O.isSome(picked)
    assertTrue(hasChoices)
    const choices = picked.value
    expect(A.map(choices, choiceText)).toEqual(["m, as 13 of 13 lines with this SKU say (suggested)", "pcs"])
    expect(A.filter(choices, (choice) => choice.suggested === true)).toHaveLength(1)
    expect(
      choiceText(Choice.make({ value: "40", label: "40 L", note: O.some("as 6 of 7 lines say"), suggested: true }))
    ).toBe("40 L, as 6 of 7 lines say (suggested)")
    expect(choiceText(Choice.make({ value: "40", label: "40 L", suggested: true }))).toBe("40 L (suggested)")
  })

  it("rowAction: a row keeps its own answer, then typing (beside a fix), leaving the row out and the page's answer", () => {
    const at = (kind: string) => lineView(ReviewState.empty, lineOf(kind).id)
    expect(otherAnswers({ view: at("comma"), extra: O.some(extra) })).toEqual(
      O.some([
        OtherAnswer.Type(),
        OtherAnswer.LeaveOut({ label: `Leave row ${lineOf("comma").line} out` }),
        OtherAnswer.Extra({ label: "Leave job J-2045 out" })
      ])
    )
    // A pick and a row with nothing proposed have no typing among the others: the first is chosen, the second typed.
    expect(otherAnswers({ view: at("unit"), extra: O.some(extra) })).toEqual(
      O.some([
        OtherAnswer.LeaveOut({ label: `Leave row ${lineOf("unit").line} out` }),
        OtherAnswer.Extra({ label: "Leave job J-2045 out" })
      ])
    )
    expect(otherAnswers({ view: at("stock"), extra: O.some(extra) })).toEqual(
      O.some([
        OtherAnswer.LeaveOut({ label: `Leave row ${lineOf("stock").line} out` }),
        OtherAnswer.Extra({ label: "Leave job J-2045 out" })
      ])
    )
    // Without the page's answer, and on a row that is ready, there is nothing more: "Leave out" as before.
    expect(otherAnswers({ view: at("comma"), extra: O.none() })).toEqual(O.none())
    const done = lineRun(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: "qty:comma", except: [] })).state
    expect(otherAnswers({ view: lineView(done, lineOf("comma").id), extra: O.some(extra) })).toEqual(O.none())
  })

  it("undo survives the decisions being kept as a draft and started from again", () => {
    const state = A.reduce(
      [
        Action.cases.AcceptGroup.make({ groupId: "qty:comma", except: [] }),
        Action.cases.Edit.make({ rowId: lineOf("unit").id, column: "unit", value: "m" })
      ] satisfies ReadonlyArray<Action>,
      ReviewState.empty,
      (before, action) => lineRun(before, action).state
    )
    // The page kept the review as plain data (a refresh, a closed tab) and starts the region from it again.
    const again = fromDraft(toDraft(state))
    expect(again.undo).toHaveLength(2)
    const undone = lineRun(again, Action.cases.Undo.make({}))
    expect(labelOf(undone)).toBe("Undone: Value changed")
    expect(lineView(undone.state, lineOf("unit").id).status).toBe("Needs")
    expect(lineView(undone.state, lineOf("comma").id).cells.qty).toBe("1.5")
    // The decisions alone are plain data: the same decisions, and a new history.
    const copy = restored(saved(state))
    expect([HashMap.size(copy.decisions), copy.undo.length]).toEqual([HashMap.size(state.decisions), 0])
  })

  it("the page counts the jobs from the person's answers, not the region", () => {
    const tally: {
      (leftOut: ReadonlyArray<string>): (state: ReviewState) => ReadonlyArray<string>
      (state: ReviewState, leftOut: ReadonlyArray<string>): ReadonlyArray<string>
    } = dual(2, (state: ReviewState, leftOut: ReadonlyArray<string>): ReadonlyArray<string> =>
      A.map(reviewJobs({ jobs, decisions: saved(state), leftOut }), (review) => review.status)
    )
    const statuses = (list: ReadonlyArray<string>) => [
      A.filter(list, (status) => status === "Ready").length,
      A.filter(list, (status) => status === "Waiting").length
    ]
    expect(statuses(tally(ReviewState.empty, []))).toEqual([16, 8])
    const comma = lineRun(ReviewState.empty, Action.cases.AcceptGroup.make({ groupId: "qty:comma", except: [] })).state
    expect(statuses(tally(comma, []))).toEqual([19, 5])
    const out = tally(ReviewState.empty, ["J-2045"])
    expect([...statuses(out), A.filter(out, (status) => status === "Out").length]).toEqual([16, 7, 1])
    expect(questionRows(jobs, ["J-2045"])).toHaveLength(7)
  })
})

describe("a model's weak guess", () => {
  it("is never a row's one-press answer: only a model's low guess is held back for typing", () => {
    expect(weakGuess({ by: O.some("Model"), confidence: O.some("Low") })).toBe(true)
    expect(weakGuess({ by: O.some("Model"), confidence: O.some("Medium") })).toBe(false)
    // A rule's low proposal is a question with two readings, answered by a press: it stays one.
    expect(weakGuess({ by: O.some("Rule"), confidence: O.some("Low") })).toBe(false)
  })

  // DECISIONS.md "Known wrong or missing", line 1: the rule had a test, the row's answer had none. The gallery's
  // "A weak name guess" draws these same rows.
  const weakFile = [...makeRows({ size: 12, clean: true }), ...weakNameRows]
  const weakViews = (file: ReadonlyArray<ReviewRow>) =>
    viewRows({
      columns,
      fixable: fixableBy([]),
      rejects: false,
      rows: file,
      state: proposing(file),
      recheck: O.some(recheck)
    })
  const answers = (file: ReadonlyArray<ReviewRow>) =>
    A.filterMap(weakViews(file), (view) =>
      RowView.guards.Needs(view) ? Result.succeed(answerOf(view.problem, view)) : Result.failVoid
    )

  it("is offered on its row as a guess beside the name box, never preselected: the row waits and its name stays empty", () => {
    const shown = A.filter(weakViews(weakFile), (view) => Str.startsWith("weak-")(view.row.id))
    expect(A.map(shown, (view) => [view.row.line, view.status, TotalCells.textOrEmpty(view.cells, "name")])).toEqual([
      [14, "Needs", ""],
      [15, "Needs", ""]
    ])
    const offered = answers(weakFile)
    expect(A.every(offered, RowAnswer.$is("Guess"))).toBe(true)
    expect(
      A.filterMap(offered, (answer) =>
        RowAnswer.$is("Guess")(answer)
          ? Result.succeed([answer.column, answer.fix.to, answer.fix.why.basis])
          : Result.failVoid
      )
    ).toEqual([
      [
        "name",
        "Hex bolt M10 × 40",
        'Name is empty on row 14; its description says "M10 x 40 zinc plated, box of 100", and the name uses words that are not in it.'
      ],
      [
        "name",
        "Flat washer M10",
        'Name is empty on row 15; its description says "M10 washer, zinc", and the name uses words that are not in it.'
      ]
    ])
    // Nothing is ready that the person did not take: twelve clean rows import, the two guesses wait.
    expect(
      result({
        words: defaultReviewWords,
        views: weakViews(weakFile),
        problemKinds: [...problemKinds, guessedNameKind]
      }).ready.length
    ).toBe(12)
  })

  it("while the same guess rated medium is the row's one-press answer", () => {
    const medium = A.map(weakFile, (row) =>
      ReviewRow.withProblem(
        row,
        O.map(ReviewRow.problemOf(row), (problem) =>
          Problem.make(
            Struct.assign(problem, {
              answer: O.match(Problem.fixOf(problem), {
                onNone: () => problem.answer,
                onSome: (fix) => ({
                  kind: "Fix" as const,
                  column: Problem.columnOf(problem),
                  fix: Fix.make(Struct.assign(fix, { confidence: O.some("Medium" as const) }))
                })
              })
            })
          )
        )
      )
    )
    expect(A.map(answers(medium), (answer) => RowAnswer.$is("Accept")(answer))).toEqual([true, true])
  })
})

describe("a fix with no confidence", () => {
  // A fix with no confidence asks for a choice, including when the person acts on a group.
  const fix = (confidence: O.Option<string>) => ({ to: "pcs", confidence, why: { alternatives: ["each"] } })
  it("is a question between its value and the alternatives, as a low one is", () => {
    expect(choicesOf(fix(O.none()))).toEqual(O.some(["pcs", "each"]))
    expect(choicesOf(fix(O.some("Low")))).toEqual(O.some(["pcs", "each"]))
  })
  it("while a medium or high one stays a single press", () => {
    expect(choicesOf(fix(O.some("Medium")))).toEqual(O.none())
    expect(choicesOf(fix(O.some("High")))).toEqual(O.none())
  })
})

describe("a quantity in the review", () => {
  it("is shown in its row's unit, and only a plain number takes one", () => {
    const onHand = { display: identity, unitFrom: O.some("uom") }
    expect(shownWith(onHand, "120", totalCells([], { uom: "EA" }))).toBe("120 EA")
    expect(shownWith(onHand, "1,250", totalCells([], { uom: "BX" }))).toBe("1,250 BX")
    // A value that does not read stays as the file has it, so the person sees what is wrong with it.
    expect(shownWith(onHand, "12 boxes", totalCells([], { uom: "BX" }))).toBe("12 boxes")
    expect(shownWith(onHand, "", totalCells([], { uom: "EA" }))).toBe("")
    expect(shownWith(onHand, "4", totalCells([], { uom: "" }))).toBe("4")
  })
})
