/**
 * Three hundred rows that share one key, read through one rival group: every keep, the Keep notice's count and each
 * row's keeper come out as they did when every row carried the list of all the others. Must not break: the expected
 * values are worked out here from the rows, never through the code under test.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"

import { Outcome, act } from "@inventory/review/Draft/Act.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { kept as keptPlace } from "@inventory/review/Draft/values/RowPlace.value"
import { RowView } from "@inventory/review/Draft/values/RowView.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { RivalGroup } from "@inventory/review/Region/values/RivalGroup.value"

import { RegionControl } from "../../src/Region/RegionControls.catalog.ts"

const size = 300
// Row n ("r5") is on line n + 1, as a file's first row is under its header; a row is named by its line.
const lineOf = (n: number): string => String(n + 1)
const numbers = A.makeBy(size, Num.increment)
const ids = A.map(numbers, (n) => `r${n}`)
// One row of the group asks something else first: its own problem names nobody, and a keep still leaves it out.
const quiet = "r250"
const group = RivalGroup.make({ ids })
const columns = [
  ReviewColumn.make({ display: identity, id: "name", label: "Name" }),
  ReviewColumn.make({ display: identity, id: "sku", label: "SKU" })
]
const rows = A.map(numbers, (n) => {
  const id = `r${n}`
  return ReviewRow.make({
    id,
    line: n + 1,
    cells: { name: `Item ${id}`, sku: "TBD" },
    standing: ReviewRow.standingOf(
      O.some(
        id === quiet
          ? Problem.make({ kind: "cost", answer: { kind: "Type", column: "name" } })
          : Problem.make({ kind: "copy", answer: { kind: "Type", column: "sku" }, rivals: O.some(group) })
      )
    )
  })
})

const views = (state: ReviewState) =>
  viewRows({ columns, fixable: fixableBy([]), rejects: false, rows, state, recheck: O.none() })
const run: {
  (action: Action): (state: ReviewState) => Outcome
  (state: ReviewState, action: Action): Outcome
} = dual(2, (state: ReviewState, action: Action): Outcome =>
  act({ columns, fixable: fixableBy([]), rejects: false, rows, state, action, recheck: O.none() })
)
const after = (actions: ReadonlyArray<Action>): ReviewState =>
  A.reduce(actions, ReviewState.empty, (state, action) => run(state, action).state)

/** Each row as the screen shows it: where it stands, the rows it names, and the row kept over it. */
const shown = (state: ReviewState) =>
  A.map(views(state), (view) => ({
    id: view.row.id,
    status: view.status,
    rivals: A.flatMap(A.fromOption(RowView.openProblem(view)), Problem.rivalsOf(view.row.id)),
    keptBy: RowView.guards.Out(view) ? view.keptBy : O.none<string>()
  }))

/** The same, written out from the rows by the rule as each row's own list of the others reads it. */
const expected = (rule: (id: string) => Omit<ReturnType<typeof shown>[number], "id">) =>
  A.map(ids, (id) => ({ id, ...rule(id) }))

const keep = (id: string) => Action.cases.Keep.make({ rowId: id })
// What a press announces, in the catalog's own terms: the Keep notice carries the count of rows it left out.
const noticeOf = Outcome.$match({
  Unchanged: () => O.none(),
  Travelled: () => O.none(),
  Acted: ({ notice }) => O.some(notice)
})
const keptNotice = (count: number) => O.some(RegionControl.cases.ActionKept.make({ count }))

describe("three hundred rows that share one key", () => {
  it("each row names every other row, and the first rival is the first other row", () => {
    expect(shown(ReviewState.empty)).toEqual(
      expected((id) =>
        id === quiet
          ? { status: "Needs", rivals: [], keptBy: O.none() }
          : { status: "Needs", rivals: A.filter(ids, (other) => other !== id), keptBy: O.none() }
      )
    )
    expect(
      A.map(["r1", "r2", "r300"], (id) =>
        Problem.firstRivalOf(Problem.make({ kind: "copy", rivals: O.some(group) }), id)
      )
    ).toEqual([O.some("r2"), O.some("r1"), O.some("r1")])
  })

  it("a keep leaves every undecided row out for the kept row, and its notice counts them", () => {
    const pressed = run(ReviewState.empty, keep("r5"))
    expect(noticeOf(pressed)).toEqual(keptNotice(size - 1))
    const state = pressed.state
    expect(shown(state)).toEqual(
      expected((id) =>
        id === "r5"
          ? { status: "Ready", rivals: [], keptBy: O.none() }
          : { status: "Out", rivals: [], keptBy: O.some(lineOf(5)) }
      )
    )
    expect(
      A.map(
        A.filter(views(state), (view) => view.row.id === "r5"),
        RowView.decidedOf
      )
    ).toEqual([O.some("Kept")])
  })

  it("rows gone or decided on purpose are not counted, and the rows still contending are named", () => {
    // A new SKU typed on one row and another left out are gone; a row with another value typed still contends.
    const gone = ["r10", "r20"]
    const decided = "r30"
    const before = after([
      Action.cases.Edit.make({ rowId: "r10", column: "sku", value: "NEW-10" }),
      Action.cases.LeaveOut.make({ rowIds: ["r20"] }),
      Action.cases.Edit.make({ rowId: decided, column: "name", value: "Another name" })
    ])
    // Before any keep, a row names every row not gone.
    const open = A.difference(ids, gone)
    expect(
      A.map(
        A.filter(shown(before), (row) => row.id === "r150"),
        (row) => row.rivals
      )
    ).toEqual([A.filter(open, (id) => id !== "r150")])
    const pressed = run(before, keep("r150"))
    // The notice counts the rows the keep leaves out: every other row neither gone nor decided on purpose.
    expect(noticeOf(pressed)).toEqual(keptNotice(A.difference(ids, ["r150", decided, ...gone]).length))
    expect(shown(pressed.state)).toEqual(
      expected((id) => {
        if (id === "r150") return { status: "Needs", rivals: [decided], keptBy: O.none() }
        if (id === decided) return { status: "Needs", rivals: ["r150"], keptBy: O.none() }
        if (id === "r10") return { status: "Ready", rivals: [], keptBy: O.none() }
        // Left out by the person, it still shows the question it had, naming the rows that still contend.
        if (id === "r20") return { status: "Out", rivals: [decided, "r150"], keptBy: O.none() }
        return { status: "Out", rivals: [], keptBy: O.some(lineOf(150)) }
      })
    )
    // A second keep on the row still contending leaves nobody more out.
    expect(noticeOf(run(pressed.state, keep(decided)))).toEqual(keptNotice(0))
  })

  it("with two rows kept, each names the other, and every other copy is left out for the first kept in file order", () => {
    // Two keeps of one key, each a person's own: the screen offers no keep on a row already left out.
    const state = {
      ...ReviewState.empty,
      decisions: HashMap.fromIterable([
        ["r200", ReviewDecision.make({ place: keptPlace })],
        ["r40", ReviewDecision.make({ place: keptPlace })]
      ])
    }
    const seen = shown(state)
    expect(A.filter(seen, (row) => row.id !== quiet)).toEqual(
      A.filter(
        expected((id) => {
          if (id === "r40") return { status: "Needs", rivals: ["r200"], keptBy: O.none() }
          if (id === "r200") return { status: "Needs", rivals: ["r40"], keptBy: O.none() }
          return { status: "Out", rivals: [], keptBy: O.some(lineOf(40)) }
        }),
        (row) => row.id !== quiet
      )
    )
    // A row whose own problem names nobody is left out for one of the kept rows, whichever the decisions name first.
    expect(
      A.map(
        A.filter(seen, (row) => row.id === quiet),
        (row) => [row.status, row.rivals, O.exists(row.keptBy, (line) => A.contains([lineOf(40), lineOf(200)], line))]
      )
    ).toEqual([["Out", [], true]])
  })
})
