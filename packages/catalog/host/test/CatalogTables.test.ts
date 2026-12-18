/**
 * The package entries and column and check names of every catalog table.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { getTableColumns, is } from "drizzle-orm"
import type { SQLiteTable } from "drizzle-orm/sqlite-core"
import { SQLiteTable as SQLiteTableClass, getTableConfig } from "drizzle-orm/sqlite-core"

import { misnamedChecks } from "@beep/d1/DrizzleCheck"

import { catalogTables } from "./support/catalogTables.ts"

/** Every table of catalog-host, read from its `*.table.ts` files: the file's name and what it exports. */
const tableFiles = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const folder = new URL("../src/", import.meta.url)
  const listed = yield* fs.readDirectory(folder.pathname)
  const names = A.filter(listed, Str.endsWith(".table.ts"))
  return yield* Effect.forEach(
    A.sort(names, Str.Order),
    (file) =>
      Effect.map(
        Effect.promise(() => import(new URL(file, folder).href)),
        (exported: Record<string, unknown>) => ({ file, exported })
      ),
    { concurrency: 1 }
  )
})

layer(NodeFileSystem.layer)("each table file", (it) => {
  it.effect(
    "holds one table, exported under its SQL name, in a file named for it in PascalCase",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
      const files = yield* tableFiles
      expect(A.map(files, ({ file }) => file)).toEqual([
        "ConfirmPlan.table.ts",
        "ConfirmPlanPiece.table.ts",
        "ImportBatch.table.ts",
        "ImportBatchRow.table.ts",
        "ImportChange.table.ts",
        "ImportChangeRow.table.ts",
        "ImportChunk.table.ts",
        "ImportDecision.table.ts",
        "ImportDecisionHistory.table.ts",
        "ImportDraft.table.ts",
        "ImportDraftFact.table.ts",
        "ImportDraftTakenBack.table.ts",
        "ImportFileRow.table.ts",
        "ImportLineRow.table.ts",
        "ImportOutcome.table.ts",
        "ImportOutcomeRow.table.ts",
        "ImportReplaced.table.ts",
        "ImportSuggestion.table.ts",
        "ImportUpload.table.ts",
        "ImportUploadChunk.table.ts",
        "ImportWriteList.table.ts",
        "Item.table.ts",
        "ItemRow.table.ts",
        "ItemRowCopy.table.ts",
        "ProjectionMarker.table.ts",
        "TeamChannel.table.ts"
      ])
      A.forEach(files, ({ file, exported }) => {
        const sqlName = Str.uncapitalize(Str.takeLeft(file, file.length - ".table.ts".length))
        expect(R.keys(exported)).toEqual([sqlName])
        expect(
          A.filterMap(
            R.toEntries(exported),
            Filter.fromPredicateOption(([key, value]) =>
              is(value, SQLiteTableClass) ? O.some([key, getTableConfig(value).name]) : O.none()
            )
          )
        ).toEqual([[sqlName, sqlName]])
      })
    })
  )

  it.effect(
    "is reached by an exact key of the host's package.json, never a pattern key",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem
    > {
      const fs = yield* FileSystem.FileSystem
      const text = yield* fs.readFileString(new URL("../package.json", import.meta.url).pathname)
      const manifest = yield* S.decodeEffect(
        // The part of a package.json read here: its entries, each a path or closed.
        S.fromJsonString(S.Struct({ exports: S.Record(S.String, S.NullOr(S.String)) }))
      )(text)
      const files = yield* tableFiles
      A.forEach(files, ({ file }) => {
        const name = Str.takeLeft(file, file.length - ".ts".length)
        expect(manifest.exports[`./${name}`]).toBe(`./src/${file}`)
      })
      expect(A.filter(R.keys(manifest.exports), Str.includes("*"))).toEqual([])
    })
  )

  it("keys every column by its stored name", () => {
    A.forEach(R.values(catalogTables), (table: SQLiteTable) => {
      A.forEach(R.toEntries(getTableColumns(table)), ([key, column]) => expect(column.name).toBe(key))
    })
  })

  it("names every check as the driver reads a refused one back", () => {
    A.forEach(R.values(catalogTables), (table: SQLiteTable) => expect(misnamedChecks(table)).toEqual([]))
  })
})
