/**
 * A staged file made from decoded rows keeps those rows, and still refuses all that `StagedTable.make` refuses of the
 * file's head and of the number of its rows. The rows themselves were checked when they were decoded: a stored piece
 * with a bad row is refused by the read (`DraftStore.slow.test.ts` in the host).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { maxColumns } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { DecodedTable } from "@inventory/catalog-domain/Staging/values/DecodedTable.value"

import { stagedTableOf } from "./support.ts"

const file = stagedTableOf({ fileName: "items.csv", headings: ["sku"], lines: [{ sku: "SHH-9574" }, { sku: "A-1" }] })
const row = O.getOrThrow(A.head(file.rows))
const column = O.getOrThrow(A.head(file.columns))

// The most rows a stored file may have, written out: the bound is `StagedTable`'s own.
const mostRows = 50_000

describe("a table of decoded rows", () => {
  // Breaks when the rows are built again (`StagedTable.make`): the finish of an upload would hold the file twice.
  it("is the table `StagedTable.make` makes, with the very rows it was given", () => {
    const made = DecodedTable.make(file)
    expect(made).toEqual(StagedTable.make(file))
    expect(made.rows).toBe(file.rows)
  })

  // Each breaks when `DecodedTable` takes its field without `StagedTable`'s check.
  it.each([
    ["a name past 255 characters", { fileName: Str.repeat(256)("a") }],
    ["a sheet's name past 200 characters", { sheet: O.some(Str.repeat(201)("a")) }],
    ["headings on row 0", { headerRowNumber: 0 }],
    ["no column", { columns: [] }],
    ["one column more than a file may have", { columns: A.makeBy(maxColumns + 1, () => column) }],
    ["one row more than a file may have", { rows: A.makeBy(mostRows + 1, () => row) }]
  ] as const)("refuses %s, as `StagedTable.make` does", (_, part) => {
    const wrong = Struct.assign(file, part)
    expect(() => StagedTable.make(wrong)).toThrow("Schema validation failed")
    expect(() => DecodedTable.make(wrong)).toThrow("Schema validation failed")
  })

  it("takes a file with as many rows as one may have", () => {
    expect(DecodedTable.make(Struct.assign(file, { rows: A.makeBy(mostRows, () => row) })).rows).toHaveLength(mostRows)
  })
})
