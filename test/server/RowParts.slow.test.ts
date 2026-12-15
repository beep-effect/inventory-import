// A file whose row holds two records, through the real handlers and SQL on a fresh D1 database: each record keeps its
// own outcome and its own changed values through the confirm, the result counts records and adds up to them, the
// view names what was created by id, and the take-back removes each record of the row and says so for each.
import { expect, layer } from "@effect/vitest"
import { Array as Arr, Effect, Layer, Option } from "effect"
import { HttpApiTest } from "effect/http-api"
import { Api, type RowOutcome } from "../../src/api/v1/Api.ts"
import { RecordsOfRow } from "../../src/server/ImportShape.ts"
import { stage, textFile } from "./support/files.ts"
import { byMonth, monthsHead } from "./support/parts.ts"
import { as, TypedApp } from "./support/app.ts"
import { upload } from "./support/upload.ts"

// The server reviews these files the way a project whose rows hold a month each would: two records for a row with a
// February quantity.
const MonthsApp = TypedApp.pipe(Layer.provide(Layer.succeed(RecordsOfRow, byMonth)))

const outcomeOf = (rows: ReadonlyArray<RowOutcome>, rowNumber: number, part?: number) =>
  Option.map(
    Arr.findFirst(rows, (row) => row.rowNumber === rowNumber && row.part === part),
    (row) => [row.code, row.outcome] as const
  )

layer(MonthsApp)("a row that holds two records", (it) => {
  it.effect("keeps both outcomes through the confirm, the result's counts and the take-back", () =>
    Effect.gen(function* () {
      const client = yield* HttpApiTest.groups(Api, ["imports", "records", "activity"])
      const marcus = as("mem_marcus")
      // Row 2 is two records, January and February, each with "ea" for its unit; row 3 is one record; row 4 is two
      // records, the second of which the person leaves out.
      const table = yield* stage(
        textFile(
          `${monthsHead}\nA-1,Alpha,5,ea,1.00,2026-03-02,,7\nB-2,Beta,3,Each,2.00,2026-03-02,,\nC-3,Gamma,4,Each,3.00,2026-03-02,,6`
        )
      )
      const staged = yield* upload({ client, table }).pipe(marcus)
      expect(staged.progress.rows).toBe(5)
      yield* client.imports
        .decide({
          params: { id: staged.id },
          payload: {
            set: { "row-2.1": { accepted: ["unit"] }, "row-2.2": { accepted: ["unit"] }, "row-4.2": { out: true } },
            clear: []
          }
        })
        .pipe(marcus)
      const confirmed = yield* client.imports
        .commit({ params: { id: staged.id }, payload: { set: {}, clear: [] } })
        .pipe(marcus)
      const result = confirmed.result
      expect(result === null ? null : [result.created, result.already, result.notImported, result.takenBack]).toEqual([
        4, 0, 1, 0
      ])
      const rows = result?.rows ?? []
      // One outcome per record, and the counts add up to the records: no record's outcome wrote over another's.
      expect(rows.length).toBe(5)
      expect((result?.created ?? 0) + (result?.already ?? 0) + (result?.notImported ?? 0)).toBe(rows.length)
      expect([
        outcomeOf(rows, 2, 1),
        outcomeOf(rows, 2, 2),
        outcomeOf(rows, 3),
        outcomeOf(rows, 4, 1),
        outcomeOf(rows, 4, 2)
      ]).toEqual([
        Option.some(["A-1-JAN", "created"]),
        Option.some(["A-1-FEB", "created"]),
        Option.some(["B-2", "created"]),
        Option.some(["C-3-JAN", "created"]),
        Option.some(["C-3-FEB", "notImported"])
      ])
      // Every row of the file is behind at least one outcome.
      expect(Arr.dedupe(Arr.map(rows, (row) => row.rowNumber))).toEqual([2, 3, 4])

      // What landed: each month its own record, with its own quantity and the unit the person accepted.
      const stored = yield* client.records.list().pipe(marcus)
      expect(Arr.map(stored, (record) => [record.code, record.quantity, record.unit])).toEqual([
        ["A-1-FEB", 7, "Each"],
        ["A-1-JAN", 5, "Each"],
        ["B-2", 3, "Each"],
        ["C-3-JAN", 4, "Each"]
      ])
      // Both records of row 2 had their unit changed: two changes of one row and one field, each kept.
      const changes = yield* client.imports.changes().pipe(marcus)
      expect(
        Arr.map(
          Arr.filter(changes, (change) => change.importId === staged.id),
          (change) => [change.rowNumber, change.part, change.code, change.field, change.to]
        )
      ).toEqual([
        [2, 1, "A-1-JAN", "unit", "Each"],
        [2, 2, "A-1-FEB", "unit", "Each"]
      ])

      // The view names what was created by id, and still lists each row once by its number.
      const view = yield* client.imports.get({ params: { id: staged.id } }).pipe(marcus)
      expect([view.createdIds, view.createdRows]).toEqual([
        ["row-2.1", "row-2.2", "row-3", "row-4.1"],
        [2, 3, 4]
      ])
      expect(view.takeBack.removable).toBe(4)

      // The take-back removes every record the confirm created, both of row 2's among them, and says so for each.
      const taken = yield* client.imports
        .takeBack({ params: { id: staged.id }, payload: { confirms: view.takeBack.confirms } })
        .pipe(marcus)
      const after = taken.result
      expect(after === null ? null : [after.created, after.notImported, after.takenBack]).toEqual([0, 1, 4])
      expect([
        outcomeOf(after?.rows ?? [], 2, 1),
        outcomeOf(after?.rows ?? [], 2, 2),
        outcomeOf(after?.rows ?? [], 4, 2)
      ]).toEqual([
        Option.some(["A-1-JAN", "takenBack"]),
        Option.some(["A-1-FEB", "takenBack"]),
        Option.some(["C-3-FEB", "notImported"])
      ])
      expect((yield* client.records.list().pipe(marcus)).length).toBe(0)
      const removed = yield* client.imports.changes().pipe(marcus)
      expect(
        Arr.map(
          Arr.filter(removed, (change) => change.importId === staged.id),
          (change) => change.takenBack
        )
      ).toEqual([true, true])
    })
  )
})
