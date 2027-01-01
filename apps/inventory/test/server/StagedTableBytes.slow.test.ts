/**
 * The body of `GET /imports/:id/table`, character for character. The server writes it from the stored pieces, a range
 * at a time, and never holds the whole table. The one thing not to break: what is sent is the JSON `StagedTable`
 * itself would write, so a page cannot tell how it was made.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedNote } from "@inventory/catalog-contract/Staging/values/StagedNote.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { upload } from "./support/upload.ts"

const quoted = `3/4" \\ "Café" 日本 🔩`
const longText = Str.repeat(30_000)("é")
const rowOf = (line: number) =>
  StagedRow.make({
    rowNumber: line + 2,
    cells: [
      StagedCell.make({ text: `A-${line}`, shown: O.none() }),
      StagedCell.make({ text: quoted, shown: O.some(`${quoted}\n`) }),
      StagedCell.make({ text: longText, shown: O.none() })
    ]
  })
const workbook = StagedTable.make({
  fileName: `${quoted}.xlsx`,
  kind: "Xlsx",
  sheet: O.some("Stock „Köln“"),
  headerRowNumber: 1,
  columns: A.map(["sku", `name "as sold"`, "remark"], (label, index) =>
    StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
  ),
  rows: [rowOf(0)],
  notes: [StagedNote.make({ kind: "BlankRows", level: "Info", message: `Skipped "blank" rows`, rows: [3, 4] })]
})
// 120 rows of 30,000 characters: no one read of the stored pieces holds them all.
const inRanges = StagedTable.make(Struct.assign(workbook, { rows: A.makeBy(120, rowOf) }))
const withoutSheet = StagedTable.make(
  Struct.assign(workbook, { fileName: "items.csv", kind: "Csv" as const, sheet: O.none(), notes: [] })
)

type Client = Effect.Success<ReturnType<typeof clientOf>>
const clientOf = () => HttpApiTest.groups(Api, ["imports"])

layer(TypedApp)("the body of a staged table, on D1", (it) => {
  // Breaks when the pieces are joined without their comma, or with one where no row follows (`tableJson`).
  it.effect.each([
    { what: "a workbook with its sheet, notes, quotes and non-ASCII text", table: workbook },
    { what: "a file with no sheet and no note", table: withoutSheet },
    { what: "a file read in several ranges", table: inRanges }
  ])(
    "is the JSON of the staged table itself: $what",
    Effect.fnUntraced(function* ({
      table
    }): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof upload>> | Effect.Error<ReturnType<Client["imports"]["table"]>> | S.SchemaError,
      TestApiNeeds<"imports"> | Scope.Scope
    > {
      const client = yield* clientOf()
      const marcus = as("mem_marcus")
      const { id } = yield* upload({ client, table }).pipe(marcus)
      const answer = yield* client.imports.table({ params: { id }, responseMode: "response-only" }).pipe(marcus)
      const body = yield* answer.text
      const expected = yield* S.encodeEffect(S.fromJsonString(StagedTable))(table)
      expect(body === expected, "the body must be the table's own JSON").toBe(true)
      expect(answer.headers["content-type"]).toBe("application/json")
      const read = yield* client.imports.table({ params: { id } }).pipe(marcus)
      expect(read).toEqual(table)
    })
  )
})
