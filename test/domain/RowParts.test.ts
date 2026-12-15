// One row of a file that holds several records: each record keeps its own id ("row-2.2") and its row's number, the
// rows and the records are counted apart and add up, rivals and rechecks find a record by its id, and a file whose
// rows are one record each reviews exactly as it always did.
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Effect } from "effect"
import {
  notImportedCsv,
  recheckRow,
  review,
  rowId,
  type RecordsOfRow,
  type ReviewedRow
} from "../../src/domain/RecordImport.ts"
import { sample, stage, textFile } from "../server/support/files.ts"
import { byMonth, byMonthOneCode, monthsHead } from "../server/support/parts.ts"

const file = `${monthsHead}\nA-1,Alpha,5,Each,1.00,2026-03-02,,7\nB-2,Beta,3,Each,2.00,2026-03-02,,`

const reviewed = (recordsOf: RecordsOfRow, extra: { readonly createdIds?: ReadonlyArray<string> } = {}) =>
  Effect.map(stage(textFile(file)), (table) => ({
    table,
    result: review({ table, choices: [], decisions: {}, storedCodeKeys: [], recordsOf, ...extra })
  }))

/** Rows of the file with no record behind them: never more than none. */
const unaccounted = (counts: { readonly fileRows: number }, rows: ReadonlyArray<ReviewedRow>): number =>
  counts.fileRows - Arr.dedupe(Arr.map(rows, (row) => row.rowNumber)).length

describe("a row that holds several records", () => {
  it("keeps the id of a row that is one record", () => {
    expect([rowId({ rowNumber: 8 }), rowId({ rowNumber: 8, part: 0 }), rowId({ rowNumber: 8, part: 2 })]).toEqual([
      "row-8",
      "row-8",
      "row-8.2"
    ])
  })

  it.effect("reviews the sample exactly as before: one record per row, ids unchanged, no parts", () =>
    Effect.gen(function* () {
      const table = yield* stage(sample("records.csv"))
      const { rows, counts } = review({ table, choices: [], decisions: {}, storedCodeKeys: [] })
      expect([counts.rows, counts.fileRows]).toEqual([13, 13])
      expect(Arr.every(rows, (row) => row.id === `row-${row.rowNumber}` && row.part === undefined)).toBe(true)
      expect(unaccounted(counts, rows)).toBe(0)
    })
  )

  it.effect("gives each record its own id and its row's number, and counts rows and records apart", () =>
    Effect.gen(function* () {
      const { result } = yield* reviewed(byMonth)
      expect(Arr.map(result.rows, (row) => [row.id, row.rowNumber, row.part, row.partLabel, row.status])).toEqual([
        ["row-2.1", 2, 1, "Jan", "ready"],
        ["row-2.2", 2, 2, "Feb", "ready"],
        ["row-3", 3, undefined, undefined, "ready"]
      ])
      expect(Arr.map(result.rows, (row) => row.record?.quantity)).toEqual([5, 7, 3])
      const { counts } = result
      expect([counts.fileRows, counts.rows]).toEqual([2, 3])
      expect(counts.ready + counts.needs + counts.out + counts.already).toBe(counts.rows)
      expect(unaccounted(counts, result.rows)).toBe(0)
    })
  )

  it.effect("keeps a row that holds no record as one entry, never dropped", () =>
    Effect.gen(function* () {
      const { result } = yield* reviewed(() => [])
      expect(Arr.map(result.rows, (row) => row.id)).toEqual(["row-2", "row-3"])
      expect(unaccounted(result.counts, result.rows)).toBe(0)
    })
  )

  it.effect("names two records of one row that share a code as rivals by id, and says which record each is", () =>
    Effect.gen(function* () {
      const { table, result } = yield* reviewed(byMonthOneCode)
      const [jan, feb] = result.rows
      expect([jan?.status, jan?.problems[0]?.rivals, jan?.problems[0]?.message]).toEqual([
        "needs",
        ["row-2.2"],
        "Code A-1 is also on row 2 · Feb with different values."
      ])
      expect(feb?.problems[0]?.rivals).toEqual(["row-2.1"])
      // Keeping January and leaving February out settles both, each by its own id.
      const settled = review({
        table,
        choices: [],
        decisions: { "row-2.1": { kept: true }, "row-2.2": { out: true } },
        storedCodeKeys: [],
        recordsOf: byMonthOneCode
      })
      expect(Arr.map(settled.rows, (row) => row.status)).toEqual(["ready", "out", "ready"])
      // The recheck after a typed value finds the record by its id, not by its row.
      const recheck = recheckRow({ table, choices: [], storedCodeKeys: [], recordsOf: byMonthOneCode })
      const values = { ...(feb?.values ?? {}) }
      expect(recheck({ id: "row-2.2", values })?.rivals).toEqual(["row-2.1"])
      expect(recheck({ id: "row-2.2", values: { ...values, code: "A-1-FEB" } })).toBeUndefined()
    })
  )

  it.effect("counts a record an earlier confirm created as already there, and only that record of its row", () =>
    Effect.gen(function* () {
      const { result } = yield* reviewed(byMonth, { createdIds: ["row-2.2"] })
      expect(Arr.map(result.rows, (row) => row.status)).toEqual(["ready", "already", "ready"])
    })
  )

  it.effect("names the record in the file of rows not imported", () =>
    Effect.gen(function* () {
      const { table } = yield* reviewed(byMonth)
      expect(notImportedCsv({ table, rows: [{ rowNumber: 2, label: "Feb", reason: "You left this row out." }] })).toBe(
        "Code,Name,Quantity,Unit,Price,Date,Note,Feb,Row,Why it was not imported\r\nA-1,Alpha,5,Each,1.00,2026-03-02,,7,2 · Feb,You left this row out."
      )
    })
  )
})
