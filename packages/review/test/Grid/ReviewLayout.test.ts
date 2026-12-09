/**
 * The review table's newer rules, each tested where it would hurt: a column that must not be cut being cut, a redo
 * that brings back something other than what was undone, a work list whose counts do not add up, a button that reads
 * "Type a item #", and a row already in the system offered "Leave out".
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { act, focusOf, labelOf, writtenOf } from "@inventory/review/Draft/Act.rules"
import { result } from "@inventory/review/Draft/Confirm.rules"
import { count } from "@inventory/review/Draft/Counts.rules"
import { askFor } from "@inventory/review/Draft/DraftWords.rules"
import { visible } from "@inventory/review/Draft/Groups.rules"
import { heldCsv } from "@inventory/review/Draft/HeldCsv.rules"
import { decisionsLeft, nextKind, workList } from "@inventory/review/Draft/Lines.rules"
import { decided } from "@inventory/review/Draft/Lines.rules"
import { fixableBy } from "@inventory/review/Draft/Standing.rules"
import { viewRows } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import type { SizedColumnInput } from "@inventory/review/Grid/ColumnPlan.rules"
import { planColumns, priorityOf, sameColumnPlan } from "@inventory/review/Grid/ColumnPlan.rules"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { columns, makeRows, problemKinds, recheck } from "@inventory/review/fixtures/fabrication"

const rows = makeRows({ size: 178 })
const views = (state: ReviewState) =>
  viewRows({ columns, fixable: fixableBy([]), rejects: false, rows, state, recheck: O.some(recheck) })
const plain = (state: ReviewState) => R.fromEntries(state.decisions)

describe("column sizing", () => {
  const name: SizedColumnInput = { id: "name", size: "Fill", need: 200, priority: 9, keep: true }
  const sku: SizedColumnInput = { id: "sku", size: "Fit", need: 120, priority: 2, keep: false }
  const unit: SizedColumnInput = { id: "unit", size: "Fit", need: 90, priority: 3, keep: false }
  const buy: SizedColumnInput = { id: "buy", size: "Fit", need: 60, priority: 0, keep: false }
  const make: SizedColumnInput = { id: "make", size: "Fit", need: 60, priority: 0, keep: false }

  it("gives every fit column its measured width and the fill columns what is left", () => {
    const plan = planColumns({ columns: [name, sku, unit, buy], fixed: 240, room: 1000 })
    expect(plan.folded).toEqual([])
    expect(plan.scrolls).toBe(false)
    expect(plan.shown).toEqual([
      { id: "name", width: 200 + (1000 - 240 - 200 - 120 - 90 - 60) },
      { id: "sku", width: 120 },
      { id: "unit", width: 90 },
      { id: "buy", width: 60 }
    ])
    expect(plan.flex).toEqual(O.some("name"))
  })

  it("moves the lowest priority into the detail first, and between equals the one furthest right", () => {
    const plan = planColumns({ columns: [name, sku, unit, buy, make], fixed: 240, room: 710 })
    // 240 + 200 + 120 + 90 + 60 + 60 = 770: one 60 px column must go, and Make is right of Buy.
    expect(plan.folded).toEqual(["make"])
    const tighter = planColumns({ columns: [name, sku, unit, buy, make], fixed: 240, room: 560 })
    // Both priority-0 columns, then the SKU (2) before the unit (3).
    expect(tighter.folded).toEqual(["sku", "buy", "make"])
  })

  it("keeps the next candidate when folding one fit column leaves exactly enough room", () => {
    const plan = planColumns({
      columns: [name, { ...sku, size: "Fill" }, buy, { ...buy, id: "other", keep: true }],
      fixed: 240,
      room: 620
    })
    expect(plan).toEqual({
      shown: [
        { id: "name", width: 200 },
        { id: "sku", width: 120 },
        { id: "other", width: 60 }
      ],
      folded: ["buy"],
      minWidth: 620,
      flex: O.some("name"),
      scrolls: false
    })
  })

  it("folds all occurrences of a selected ID together", () => {
    const plan = planColumns({ columns: [name, buy, { ...buy, keep: true }, sku], fixed: 240, room: 560 })
    expect(plan.folded).toEqual(["buy", "buy"])
    expect(plan.shown).toEqual([
      { id: "name", width: 200 },
      { id: "sku", width: 120 }
    ])
  })

  it("compares every field of independently built plans", () => {
    const input = { columns: [name, sku, buy, make], fixed: 240, room: 620 }
    const plan = planColumns(input)
    expect(sameColumnPlan(plan, planColumns(input))).toBe(true)
    const changed = [
      Struct.assign(plan, { shown: A.map(plan.shown, (column) => ({ ...column, width: column.width + 1 })) }),
      Struct.assign(plan, { shown: A.reverse(plan.shown) }),
      Struct.assign(plan, { flex: O.none() }),
      Struct.assign(plan, { folded: [] }),
      Struct.assign(plan, { minWidth: plan.minWidth + 1 }),
      Struct.assign(plan, { scrolls: !plan.scrolls })
    ]
    for (const other of changed) expect(sameColumnPlan(plan, other)).toBe(false)
  })

  it("never cuts a fit column: what must stay and does not fit scrolls sideways instead", () => {
    const plan = planColumns({
      columns: [name, { ...sku, keep: true }, { ...unit, keep: true }],
      fixed: 240,
      room: 500
    })
    expect(plan.folded).toEqual([])
    expect(plan.scrolls).toBe(true)
    expect(plan.minWidth).toBe(240 + 200 + 120 + 90)
    expect(A.findFirst(plan.shown, (column) => column.id === "sku").pipe(O.map((column) => column.width))).toEqual(
      O.some(120)
    )
  })

  it.prop(
    "every fit column shown keeps its measured width, and the table fits the room unless it must scroll",
    {
      needs: S.Array(S.Int.check(S.isBetween({ minimum: 20, maximum: 400 }))).check(
        S.isMinLength(1),
        S.isMaxLength(10)
      ),
      room: S.Int.check(S.isBetween({ minimum: 300, maximum: 2400 }))
    },
    ({ needs, room }) => {
      const sized = A.map(needs, (need, index): SizedColumnInput => ({
        id: `c${index}`,
        size: index === 0 ? "Fill" : "Fit",
        need,
        priority: index % 3,
        keep: index === 0
      }))
      const plan = planColumns({ columns: sized, fixed: 200, room })
      for (const shown of plan.shown) {
        const found = A.findFirst(sized, (candidate) => candidate.id === shown.id)
        assertTrue(O.isSome(found), "expected a present test value")
        const column = found.value
        if (column.size === "Fit") expect(shown.width).toBe(column.need)
        else expect(shown.width).toBeGreaterThanOrEqual(column.need)
      }
      if (!plan.scrolls) expect(plan.minWidth).toBeLessThanOrEqual(room)
      // The plan accounts for every input column.
      expect(plan.shown.length + plan.folded.length).toBe(sized.length)
    }
  )

  it("reads a column's priority from its number, else from core", () => {
    expect([
      priorityOf({ priority: O.some(5), core: false }),
      priorityOf({ priority: O.none(), core: true }),
      priorityOf({ priority: O.none(), core: false })
    ]).toEqual([5, 1, 0])
  })
})

describe("undo and redo", () => {
  const ready = A.filter(rows, (row) => O.isNone(ReviewRow.problemOf(row)))
  const needing = A.filter(rows, (row) => O.isSome(ReviewRow.problemOf(row)))
  const PickKind = LiteralKit(["LeaveOut", "Edit", "Accept", "Undo", "Redo"])
  class Pick extends S.Opaque<Pick, { readonly brand: unique symbol }>()(
    S.Struct({
      kind: PickKind,
      at: S.Int.check(S.isBetween({ minimum: 0, maximum: 40 }))
    })
  ) {}
  const actionOf = (pick: Pick): Action => {
    const one = ready[pick.at % ready.length]
    assertDefined(one)
    const open = needing[pick.at % needing.length]
    assertDefined(open)
    const subject = O.flatMap(ReviewRow.problemOf(open), Problem.columnOf)
    assertTrue(O.isSome(subject), "expected a present test value")
    const column = subject.value
    return PickKind.match(pick.kind, {
      LeaveOut: (): Action => Action.cases.LeaveOut.make({ rowIds: [one.id] }),
      Edit: (): Action => Action.cases.Edit.make({ rowId: open.id, column, value: `v${pick.at}` }),
      Accept: (): Action => Action.cases.Accept.make({ rowIds: [open.id] }),
      Undo: (): Action => Action.cases.Undo.make({}),
      Redo: (): Action => Action.cases.Redo.make({})
    })
  }
  const press = ({ state, action }: { readonly state: ReviewState; readonly action: Action }) =>
    act({ columns, fixable: fixableBy([]), rejects: false, rows, state, action, recheck: O.some(recheck) })

  const play = (picks: ReadonlyArray<Pick>): ReviewState => {
    const prefix = A.reduce(picks, ReviewState.empty, (state, pick) => press({ state, action: actionOf(pick) }).state)
    const row = ready[0]
    assertDefined(row)
    const appended = press({
      state: prefix,
      action: Action.cases.Edit.make({ rowId: row.id, column: "name", value: "History anchor" })
    })
    expect(writtenOf(appended)).toHaveLength(1)
    expect(appended.state.undo.length).toBe(prefix.undo.length + 1)
    return appended.state
  }

  const undo = (state: ReviewState): ReviewState => {
    expect(state.undo.length).toBeGreaterThan(0)
    const undone = press({ state, action: Action.cases.Undo.make({}) }).state
    expect(undone.redo.length).toBeGreaterThan(0)
    return undone
  }

  it.prop(
    "a redo right after an undo brings back exactly the decisions that were undone",
    { picks: S.Array(Pick).check(S.isMaxLength(15)) },
    ({ picks }) => {
      const state = play(picks)
      const undone = undo(state)
      const redone = press({ state: undone, action: Action.cases.Redo.make({}) }).state
      expect(plain(redone)).toEqual(plain(state))
      expect(redone.undo.length).toBe(state.undo.length)
      expect(redone.redo.length).toBe(state.redo.length)
    }
  )

  it.prop(
    "an undo right after a redo takes the same decisions back again",
    { picks: S.Array(Pick).check(S.isMaxLength(15)) },
    ({ picks }) => {
      const state = undo(play(picks))
      const redone = press({ state, action: Action.cases.Redo.make({}) }).state
      expect(redone.undo.length).toBe(state.undo.length + 1)
      expect(plain(undo(redone))).toEqual(plain(state))
    }
  )

  it.prop("any new decision empties the redo stack", { picks: S.Array(Pick).check(S.isMaxLength(15)) }, ({ picks }) => {
    const state = undo(play(picks))
    const row = ready[0]
    assertDefined(row)
    const outcome = press({
      state,
      action: Action.cases.Edit.make({ rowId: row.id, column: "name", value: "New future" })
    })
    expect(A.map(writtenOf(outcome), (write) => write.decision.edits.name)).toEqual(["New future"])
    expect(outcome.state.redo).toEqual([])
  })

  it("undo moves a step to redo, redo moves it back, and each says what it did", () => {
    const row = ready[0]
    assertDefined(row)
    const left = act({
      columns,
      recheck: O.none(),
      fixable: fixableBy([]),
      rejects: false,
      rows,
      state: ReviewState.empty,
      action: Action.cases.LeaveOut.make({ rowIds: [row.id] })
    })
    const undone = act({
      columns,
      recheck: O.none(),
      fixable: fixableBy([]),
      rejects: false,
      rows,
      state: left.state,
      action: Action.cases.Undo.make({})
    })
    expect([undone.state.undo.length, undone.state.redo.length]).toEqual([0, 1])
    expect(labelOf(undone)).toBe("Undone: 1 row left out")
    const redone = act({
      columns,
      recheck: O.none(),
      fixable: fixableBy([]),
      rejects: false,
      rows,
      state: undone.state,
      action: Action.cases.Redo.make({})
    })
    expect([redone.state.undo.length, redone.state.redo.length]).toEqual([1, 0])
    expect(labelOf(redone)).toBe("Redone: 1 row left out")
    expect(focusOf(redone)).toEqual(O.some(row.id))
    // Nothing to redo: nothing happens.
    expect(
      labelOf(
        act({
          columns,
          recheck: O.none(),
          fixable: fixableBy([]),
          rejects: false,
          rows,
          state: redone.state,
          action: Action.cases.Redo.make({})
        })
      )
    ).toBe("")
  })
})

describe("the work list", () => {
  it("lists each kind with rows left, keeps a finished one ticked, and its counts add up to Needs you", () => {
    const counts = count(views(ReviewState.empty))
    const seen = HashSet.fromIterable(A.map(problemKinds, (kind) => kind.id))
    const list = workList({ counts, problemKinds, seen })
    expect(A.reduce(list, 0, (sum, item) => sum + item.left)).toBe(counts.needs)
    // Leave every row of the first kind out: it stays on the list, ticked, with none left.
    const first = list[0]
    assertDefined(first)
    const ids = A.map(
      A.filter(rows, (row) => O.exists(ReviewRow.problemOf(row), (problem) => problem.kind === first.kind.id)),
      (row) => row.id
    )
    const state = act({
      columns,
      recheck: O.none(),
      fixable: fixableBy([]),
      rejects: false,
      rows,
      state: ReviewState.empty,
      action: Action.cases.LeaveOut.make({ rowIds: ids })
    }).state
    const after = workList({ counts: count(views(state)), problemKinds, seen })
    expect(after[0]).toEqual({ kind: first.kind, left: 0, done: true })
    expect(A.reduce(after, 0, (sum, item) => sum + item.left)).toBe(count(views(state)).needs)
    // A kind that never had rows is not listed.
    expect(A.every(workList({ counts, problemKinds, seen: HashSet.empty() }), (item) => item.left > 0)).toBe(true)
  })

  it("next problem goes down the list to the next kind with rows left, then from the top", () => {
    const counts = count(views(ReviewState.empty))
    const list = workList({ counts, problemKinds, seen: HashSet.empty() })
    const [a, b] = list
    assertDefined(a)
    assertDefined(b)
    expect(nextKind({ list, from: O.some(a.kind.id) })).toEqual(O.some(b.kind.id))
    expect(nextKind({ list, from: O.map(A.last(list), (item) => item.kind.id) })).toEqual(O.some(a.kind.id))
    const done = A.map(list, (item) => Struct.assign(item, { left: 0, done: true }))
    expect(nextKind({ list: done, from: O.some(a.kind.id) })).toEqual(O.none())
  })

  it("counts a group of identical fixes as one decision", () => {
    const all = views(ReviewState.empty)
    const needs = count(all).needs
    expect(decisionsLeft(all, [])).toBeLessThan(needs)
    expect(decisionsLeft(all, [])).toBeGreaterThan(0)
  })
})

describe("words for a typed value", () => {
  it("names the column after Set, so no article is guessed", () => {
    expect(askFor("Item #")).toBe("Set item #")
    expect(askFor("Why")).toBe("Set why")
    expect(askFor("SKU")).toBe("Set SKU")
    expect(askFor("Name")).toBe("Set name")
    expect(askFor("Purchase price")).toBe("Set purchase price")
    expect(askFor("eBay ID")).toBe("Set eBay ID")
    for (const label of ["Item #", "Why", "Unit", "Owner", "SKU"]) expect(askFor(label)).not.toMatch(/\ban? /)
  })
})

describe("a row already in the system", () => {
  const stored: ReviewRow = ReviewRow.make({
    id: "row-900",
    line: 900,
    cells: { name: "Hex bolt M6", sku: "HB-M6" },
    standing: { kind: "Stored" }
  })
  const all = [...rows, stored]
  const viewsOf = (state: ReviewState) =>
    viewRows({ columns, fixable: fixableBy([]), rejects: false, rows: all, state, recheck: O.some(recheck) })

  it("counts apart, shows under All only, and is held with its own reason", () => {
    const counts = count(viewsOf(ReviewState.empty))
    expect(counts.stored).toBe(1)
    expect(counts.needs + counts.ready + counts.out + counts.stored).toBe(counts.total)
    const shows = (filter: "All" | "Needs" | "Ready" | "Out") =>
      A.some(
        visible({ kind: O.none(), views: viewsOf(ReviewState.empty), filter }),
        (view) => view.row.id === stored.id
      )
    expect(shows("All")).toBe(true)
    for (const filter of ["Needs", "Ready", "Out"] as const) expect(shows(filter)).toBe(false)
    const held = A.findFirst(
      result({ words: defaultReviewWords, views: viewsOf(ReviewState.empty), problemKinds }).held,
      (row) => row.id === stored.id
    )
    expect(held).toEqual(O.some({ id: stored.id, line: 900, reason: "Already there", decidedBy: "Stored" }))
    expect(
      heldCsv({
        views: viewsOf(ReviewState.empty),
        columns,
        problemKinds,
        words: Struct.assign(defaultReviewWords, { stored: "Stored" })
      })
    ).toContain("900,Stored,Hex bolt M6")
  })

  it("cannot be left out or edited: there is nothing to decide", () => {
    expect(
      labelOf(
        act({
          columns,
          recheck: O.none(),
          fixable: fixableBy([]),
          rejects: false,
          rows: all,
          state: ReviewState.empty,
          action: Action.cases.LeaveOut.make({ rowIds: [stored.id] })
        })
      )
    ).toBe("")
    expect(
      labelOf(
        act({
          columns,
          recheck: O.none(),
          fixable: fixableBy([]),
          rejects: false,
          rows: all,
          state: ReviewState.empty,
          action: Action.cases.Edit.make({ rowId: stored.id, column: "name", value: "X" })
        })
      )
    ).toBe("")
  })
})

describe("the table fits at 1440", () => {
  // At 1440 by 900 with the sidebar open the review's table has about 1,130 px, less the work list on Needs you.
  const room = 1134
  const fit: {
    (need: number, priority: number): (id: string) => SizedColumnInput
    (id: string, need: number, priority: number): SizedColumnInput
  } = dual(3, (id: string, need: number, priority: number): SizedColumnInput => ({
    id,
    size: "Fit",
    need,
    priority,
    keep: false
  }))
  const fill: {
    (need: number, priority: number): (id: string) => SizedColumnInput
    (id: string, need: number, priority: number): SizedColumnInput
  } = dual(3, (id: string, need: number, priority: number): SizedColumnInput => ({
    id,
    size: "Fill",
    need,
    priority,
    keep: false
  }))

  it("moves columns into the row's detail, a second description included, before it scrolls sideways", () => {
    const columns = [
      { ...fill("name", 200, 0), keep: true },
      { ...fill("reason", 180, 0), keep: true },
      fill("description", 200, 1),
      fill("supplier", 200, 1),
      fit("part", 150, 2),
      fit("pack", 140, 1),
      fit("price", 110, 2),
      fit("lead", 90, 0),
      fit("date", 110, 0),
      fill("note", 200, 0)
    ]
    const plan = planColumns({ columns, fixed: 360 + 120, room })
    expect(plan.scrolls).toBe(false)
    expect(plan.minWidth).toBeLessThanOrEqual(room)
    expect(A.map(plan.shown, (column) => column.id)).toEqual(["name", "reason", "description"])
    expect(plan.folded).toEqual(["supplier", "part", "pack", "price", "lead", "date", "note"])
  })
})

it("counts phone progress through completion and when the queue grows", () => {
  expect(decided({ total: 4, left: 3 })).toEqual({ done: 1, all: 4 })
  expect(decided({ total: 4, left: 0 })).toEqual({ done: 4, all: 4 })
  expect(decided({ total: 2, left: 4 })).toEqual({ done: 0, all: 4 })
})
