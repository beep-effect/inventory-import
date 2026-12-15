// The server applies the person's decisions with `review` (src/domain); the screen applies them with the review
// region's own logic (src/web/components/review). These must agree, or the button would say "Import 9 records" and
// the server would write a different number. This test drives the region's logic the way the screen does, through
// the same adapter, and compares the two after every step.
// @effect-diagnostics nodeBuiltinImport:off
import { readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Effect, Order, String as Str } from "effect"
import {
  firstDecisions,
  recheckRow,
  review,
  type SavedDecisions,
  stageTable,
  type StagedTable
} from "../../src/domain/RecordImport.ts"
import { readSpreadsheet } from "../../src/web/lib/spreadsheet/index.ts"
import {
  act,
  type Action,
  restored,
  result,
  saved,
  viewRows,
  waitingGroups
} from "../../src/web/components/review/logic.ts"
import type { ReviewRow, ReviewState } from "../../src/web/components/review/types.ts"
import { regionKinds, toRegionProblem, toRegionRows } from "../../src/web/pages/import/reviewAdapter.ts"

/** A file from `public/samples/`, as the browser would hold it after the person chose it. */
const sample = (name: string): File =>
  new File([readFileSync(new URL(`../../public/samples/${name}`, import.meta.url))], name)

/** Reads and stages a file exactly as the upload screen does. */
const stage = (file: File): Effect.Effect<StagedTable> =>
  Effect.orDie(Effect.map(readSpreadsheet({ file }), (table) => stageTable({ table })))

/** The rows of the sample only a person can settle, once every group that is not a question is taken. */
const LEFT: ReadonlyArray<readonly [number, string]> = [
  [3, "clash"],
  [6, "date"],
  [9, "date"],
  [11, "clash"],
  [13, "missing"]
]

/** One screen: the decisions the server would be sent, and the region's own state, kept in step. */
const screen = (table: StagedTable, mode: "propose" | "apply") => {
  const input = { table, choices: [], storedCodeKeys: [] }
  const check = recheckRow(input)
  const recheck = (asked: { row: ReviewRow; cells: Readonly<Record<string, string>> }) => {
    const problem = check({ id: asked.row.id, values: asked.cells })
    return problem === undefined ? undefined : toRegionProblem(problem)
  }
  let decisions: SavedDecisions = firstDecisions({ table, choices: [], mode })
  let state: ReviewState = restored(decisions)
  const derive = () => {
    const current = review({ ...input, decisions })
    const rows = toRegionRows(current, decisions)
    return { current, rows, views: viewRows({ rows, state, recheck }) }
  }
  return {
    derive,
    get decisions() {
      return decisions
    },
    /** One action of the person's, then what the screen does next: keep the decisions and derive the rows again. */
    press(action: Action) {
      const { rows } = derive()
      state = act({ rows, state, action, recheck }).state
      decisions = saved(state)
    },
    /** Every row stands the same in the region and in the domain. */
    agree() {
      const { current, views } = derive()
      const region = Arr.map(views, (view) => [view.row.line, view.status])
      const domain = Arr.map(current.rows, (row) => [row.rowNumber, row.status])
      expect(region).toEqual(domain)
      return { current, views }
    }
  }
}

describe("the screen and the server apply decisions the same way", () => {
  for (const mode of ["propose", "apply"] as const) {
    it.effect(`on the sample file, with rule fixes set to ${mode}`, () =>
      Effect.gen(function* () {
        const table = yield* stage(sample("records.csv"))
        const s = screen(table, mode)
        s.agree()

        // Take every group that is not a question, as the person would with "Use Each for the 2 ticked", until
        // none is left. Each accept can uncover the next problem of the same rows.
        for (let round = 0; round < 40; round += 1) {
          const group = Arr.findFirst(
            waitingGroups({ views: s.derive().views }),
            (candidate) => candidate.confidence !== "low"
          )
          if (group._tag === "None") break
          s.press({ type: "acceptGroup", groupId: group.value.id })
          s.agree()
        }
        // What is left are the rows only a person can settle: the code two rows share, the dates with two
        // readings, and the empty code.
        const left = Arr.filter(s.derive().views, (view) => view.status === "needs")
        expect(Arr.map(left, (view) => [view.row.line, view.problem?.kind])).toEqual(LEFT)

        s.press({ type: "edit", rowId: "row-13", column: "code", value: "CUT-115" })
        s.agree()
        // 03/04/2026 read with the month first, typed as the person would pick it.
        s.press({ type: "edit", rowId: "row-6", column: "date", value: "2026-03-04" })
        s.agree()
        s.press({ type: "keep", rowId: "row-3" })
        s.agree()
        s.press({ type: "leaveOut", rowIds: ["row-9"] })
        s.agree()
        s.press({ type: "undo" })
        s.agree()
        s.press({ type: "redo" })
        s.agree()
        // Two ways the region alone would count a row the server holds back. Keep row 11 too: only the first kept
        // row may win.
        s.press({ type: "keep", rowId: "row-11" })
        s.agree()
        // And a code typed into a rival that still collides with the row it shared a code with.
        s.press({ type: "edit", rowId: "row-11", column: "code", value: " brk-060 " })
        s.agree()
        s.press({ type: "edit", rowId: "row-11", column: "code", value: "BRK-060-G" })
        const { current, views } = s.agree()

        // What the screen would hand over is what the server would write: the same rows, values and provenance.
        const handed = result({ views, problemKinds: regionKinds })
        const ready = Arr.filter(current.rows, (row) => row.status === "ready")
        expect(Arr.map(handed.ready, (row) => row.line)).toEqual(Arr.map(ready, (row) => row.rowNumber))
        expect(Arr.map(handed.ready, (row) => row.cells)).toEqual(Arr.map(ready, (row) => row.values))
        type Line = { column: string; from: string; to: string; source: string; decidedBy: string; how: string }
        const byColumn = (list: ReadonlyArray<Line>) =>
          Arr.sort(
            list,
            Order.mapInput(Order.String, (line: Line) => line.column)
          )
        expect(
          Arr.map(handed.ready, (row) =>
            byColumn(
              Arr.map(row.changes, (change) => ({
                column: change.column,
                from: change.from,
                to: change.to,
                source: change.source,
                decidedBy: change.decidedBy,
                how: change.how
              }))
            )
          )
        ).toEqual(
          Arr.map(ready, (row) =>
            byColumn(
              Arr.map(row.changes, (change) => ({
                column: change.field,
                from: change.from,
                to: change.to,
                source: change.source,
                decidedBy: change.decidedBy,
                how: change.how
              }))
            )
          )
        )
        expect(
          Arr.map(
            Arr.filter(handed.ready, (row) => row.kept),
            (row) => row.line
          )
        ).toEqual(
          Arr.map(
            Arr.filter(ready, (row) => row.kept),
            (row) => row.rowNumber
          )
        )
        const held = Arr.filter(current.rows, (row) => row.status !== "ready")
        expect(Arr.map(handed.held, (row) => [row.line, row.decidedBy])).toEqual(
          Arr.map(held, (row) => [row.rowNumber, row.status === "out" ? "person" : "nobody"])
        )
      })
    )
  }
})

describe("what the review screen is handed for a pick and for spaces", () => {
  it.effect(
    "a unit no rule reads is a pick among the listed units, and only a blank one suggests the file's commonest",
    () =>
      Effect.gen(function* () {
        const table = yield* stage(
          new File(
            [
              "Code,Name,Quantity,Unit,Date\nA-1,One,1,Each,2026-03-02\nA-2,Two,1,Each,2026-03-02\nA-3,Three,1,,2026-03-02\nA-4,Four,1,dozen,2026-03-02\n"
            ],
            "records.csv"
          )
        )
        const decisions = firstDecisions({ table, choices: [], mode: "propose" })
        const current = review({ table, choices: [], decisions, storedCodeKeys: [] })
        const rows = toRegionRows(current, decisions)
        const unitRows = Arr.filter(
          rows,
          (row) => row.problem?.column === "unit" && row.problem.fix === undefined && row.problem.kind !== "column"
        )
        // Nothing is proposed in the cell: every one of these is a pick with no default.
        expect(Arr.every(unitRows, (row) => row.problem?.choices?.length === 6 && row.problem.fix === undefined)).toBe(
          true
        )
        const suggested = Arr.map(unitRows, (row) =>
          Arr.join(
            [
              row.problem?.kind ?? "",
              ...Arr.map(
                Arr.filter(row.problem?.choices ?? [], (choice) => choice.suggested === true),
                (choice) => `${choice.value}, ${choice.note ?? ""}`
              )
            ],
            ": "
          )
        )
        expect(Arr.dedupe(suggested)).toEqual(["missing: Each, as 2 of 4 rows say", "unit"])
      })
  )

  it.effect("spaces round a code are one group per column, named by the fix, each row keeping its own value", () =>
    Effect.gen(function* () {
      const table = yield* stage(
        new File(
          [
            "Code,Name,Quantity,Unit,Date\n BRK-040,Steel bracket,1,Each,2026-03-02\nBRK-060 ,Steel bracket 60, 2,Each,2026-03-02\n"
          ],
          "records.csv"
        )
      )
      const s = screen(table, "propose")
      const groups = Arr.filter(waitingGroups({ views: s.derive().views }), (group) => group.kind === "spaces")
      expect(Arr.map(groups, (group) => [group.id, group.label, group.rowIds.length > 1])).toEqual([
        ["code:trim", "the value without its spaces", true]
      ])
      const group = groups[0]
      if (group === undefined) return
      s.press({ type: "acceptGroup", groupId: group.id })
      const { current } = s.agree()
      const trimmed = Arr.filter(current.rows, (row) => Arr.contains(group.rowIds, row.id))
      expect(Arr.map(trimmed, (row) => row.values.code)).toEqual(Arr.map(trimmed, (row) => Str.trim(row.file.code)))
      expect(Arr.dedupe(Arr.map(trimmed, (row) => row.values.code)).length).toBe(trimmed.length)
    })
  )
})
