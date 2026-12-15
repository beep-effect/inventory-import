/**
 * Checks that Alchemy recognizes migrations after they move into folders. A database migrated from flat files, as
 * production was at `v0.7.0` (0001 to 0008) and as staging was at the commit before the re-housing (0001 to 0014),
 * then migrated from the folders, with the installed `@alchemy.run/sql` and `@alchemy.run/cloudflare`'s D1 executor:
 * the code a deploy and `bun run dev` run. Each applied row is carried to its folder's name by its hash (id, hash and
 * time kept), nothing applied runs again (0001 would fail on `create table "user"`), the rest is applied once, the
 * database's rows are kept, and a second run changes nothing. The flat folder is made from the folders' own files,
 * whose hashes are checked first against the ones the flat files had, so both starting points are the files the
 * deployed ledgers recorded. On a fresh local D1 in workerd (`@beep/d1/D1Test`), with no migration of its own.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { D1QueryResult } from "@alchemy.run/cloudflare/D1/ApplyMigrations"
import { makeD1MigrationExecutor } from "@alchemy.run/cloudflare/D1/ApplyMigrations"
import type { SqlExecutor } from "@alchemy.run/sql/Migrations"
import { ALCHEMY_DEFAULT_TABLE, applyMigrations, readMigrationRecords } from "@alchemy.run/sql/Migrations"
import type { D1Database } from "@cloudflare/workers-types"
import { unstable_splitSqlQuery } from "wrangler"

import { D1Binding } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { withStatics } from "@beep/schema/SchemaUtils"

/** The app's migrations folder. */
const migrations = new URL("../../migrations/", import.meta.url)

/**
 * Each re-housed migration's folder, with the sha256 of its file as the flat folder had it (and as `v0.7.0` had
 * 0001 to 0008): the hash Alchemy recorded for it on each deployed stage.
 */
const rehoused = [
  ["20261118191225_0001_init", "b327361c6af6e7a289a852e35576db21b31171f38496f976d3bf6bba473655a0"],
  ["20261120112313_0002_column_moves", "aa2820eecf2e1748a16714e4c2cbe493d7d8127a3da4f21797f4de125be0e386"],
  ["20261120131349_0003_match_take_backs", "49ac4172581556539bdbad49fb61556054f37de2bdbbdacae618d5738461de39"],
  ["20261122053306_0004_write_lists", "76ac82b9bb8eb05cd8d098b27d6d5f57a8faace60df58a9effe9312a55b50fa6"],
  ["20261122072713_0005_decision_revision", "361351e85555b69f356f2a7202f91a4215b4822e4e37a9beda7f0ba32ad91cff"],
  ["20261122081730_0006_take_backs_kept_from", "dd06e2b81365ec82380f6cce95c45ea406cfbf30de7c5473a8f4cb93bf6bb314"],
  ["20261122103203_0007_decision_last_saved", "51db4a01dbe2b57a38a1fff3383b24bbc4f47c11cde7965282ed9c27d2f99bdd"],
  ["20261123060612_0008_item_checks", "e785dafe3a04ad731d630b9223f2106b51089cbe2845f24a92a60bc4fbbed90d"],
  ["20261129210828_0009_activity_reference", "df4767fc280781df11a301f63d04c04381a12938612310df338c14b69f9a3e48"],
  ["20261130030346_0010_draft_rows", "7fda38253860d073e4c821f7d92253bffe597e24e3974e5c6459c7068bb7ade8"],
  ["20261130033003_0011_item_rows", "a4be5a993223bc1ec307406c7a20da53a9065b762be34723d467f61448e4316b"],
  ["20261130044507_0012_confirm_plans", "950cc67fd93dfca9e14c89f5b5581e0cab95d0529900e089369c35b64c3cea36"],
  ["20261130070638_0013_confirm_plan_expiry", "23f14a68923a925bbad50f32fdb66780e90fb788b9509dd58d005a5740aa6825"],
  ["20261201022556_0014_import_batch_rows", "9a6990d4f34d44dca2a3bae4922c932eddaf837d46fb523957f808ce547b23a9"]
] as const

const folders = A.map(rehoused, ([folder]) => folder)
const hashes = A.map(rehoused, ([, hash]) => hash)

/** The name a migration had as a flat file: its folder's name after the time. */
const flatName = (folder: string) => `${Str.slice(15)(folder)}.sql`

/** One row of Alchemy's ledger, as a case reads it back. */
class LedgerRow extends S.Opaque<LedgerRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "The row's id, which a rename keeps" })),
    name: S.String.pipe(S.annotateKey({ description: "The migration's name: its file, or its folder" })),
    hash: S.String.pipe(S.annotateKey({ description: "The sha256 of the migration's file" })),
    applied_at: S.String.pipe(S.annotateKey({ description: "When it was applied, which a rename keeps" }))
  }).annotate({ description: "One row of __alchemy_migrations" })
) {
  static readonly Collection = S.Array(LedgerRow).pipe(
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}

/** The D1 query surface Alchemy's executor takes, over the test database's binding: each statement in one batch. */
const rawOn = (db: D1Database) =>
  Effect.fnUntraced(function* (sql: string): Effect.fn.Return<D1QueryResult, D1Error> {
    const statements = yield* Effect.try({ try: () => unstable_splitSqlQuery(sql), catch: D1Error.atExecution })
    if (!A.isReadonlyArrayNonEmpty(statements)) return { result: [] }
    const results = yield* Effect.tryPromise({
      try: () => db.batch(A.map(statements, (statement) => db.prepare(statement))),
      catch: D1Error.atExecution
    })
    return { result: A.map(results, (each) => ({ results: each.results, success: each.success, meta: each.meta })) }
  })

/** A fresh database with no migration, and Alchemy's D1 executor on it. */
const freshExecutor = Effect.fnUntraced(function* (): Effect.fn.Return<
  SqlExecutor,
  never,
  Scope.Scope | FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const empty = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-rehoused-none-" }).pipe(Effect.orDie)
  const context = yield* Layer.build(
    D1Test.layer(D1TestOptions.make({ migrations: new URL(`file://${empty}/`) }))
  ).pipe(Effect.orDie)
  const raw = rawOn(Context.get(context, D1Binding))
  return makeD1MigrationExecutor(raw)
})

/** A flat folder of the first `count` migrations, each folder's file under the name it had. */
const flatFolder = Effect.fnUntraced(function* (
  count: number
): Effect.fn.Return<string, never, Scope.Scope | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const source = yield* path.fromFileUrl(migrations).pipe(Effect.orDie)
  const flat = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-rehoused-flat-" }).pipe(Effect.orDie)
  yield* Effect.forEach(
    A.take(folders, count),
    (folder) =>
      fs.copyFile(path.join(source, folder, "migration.sql"), path.join(flat, flatName(folder))).pipe(Effect.orDie),
    { concurrency: 1, discard: true }
  )
  return flat
})

/** Migrates the database from `dir` with Alchemy's code, on its own ledger. */
const appliedFrom = (input: { readonly executor: SqlExecutor; readonly dir: string }) =>
  applyMigrations({ resolved: { dir: input.dir, table: ALCHEMY_DEFAULT_TABLE }, executor: input.executor }).pipe(
    Effect.orDie
  )

/** The ledger's rows, oldest first. */
const ledger = (executor: SqlExecutor) =>
  executor
    .query(`SELECT id, name, hash, applied_at FROM ${ALCHEMY_DEFAULT_TABLE} ORDER BY id`)
    .pipe(Effect.flatMap(LedgerRow.Collection.decodeUnknownEffect), Effect.orDie)

/** A row the database held before the folders, which must still be there after. */
const keptRow =
  "INSERT INTO verification (id, identifier, value, expiresAt, createdAt, updatedAt) VALUES ('kept', 'made before', " +
  "'v', '2026-12-31T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')"

/** From a flat folder of the first `count` migrations to the folders: every check of the move. */
const fromFlat = Effect.fnUntraced(function* (
  count: number
): Effect.fn.Return<void, never, Scope.Scope | FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path
  const executor = yield* freshExecutor()
  const flat = yield* flatFolder(count)
  yield* appliedFrom({ executor, dir: flat })
  yield* executor.batch([keptRow]).pipe(Effect.orDie)
  const before = yield* ledger(executor)
  expect(A.map(before, (row) => row.name)).toEqual(A.map(A.take(folders, count), flatName))
  expect(A.map(before, (row) => row.hash)).toEqual(A.take(hashes, count))

  const dir = yield* path.fromFileUrl(migrations).pipe(Effect.orDie)
  yield* appliedFrom({ executor, dir })
  const after = yield* ledger(executor)
  // Every row the flat folder applied is the same row under its folder's name: same id, hash and time.
  expect(A.take(after, count)).toEqual(
    A.map(before, (row, index) => LedgerRow.make(Struct.assign(row, { name: A.getUnsafe(folders, index) })))
  )
  // The rest of the fourteen applied once each, after them.
  expect(A.map(A.take(after, 14), (row) => row.name)).toEqual(folders)
  expect(A.map(A.take(after, 14), (row) => row.hash)).toEqual(hashes)
  // Any migration written after the fourteen applied once each, in name order: one row a migration.
  const records = yield* readMigrationRecords(dir).pipe(Effect.orDie)
  expect(A.map(A.drop(after, 14), (row) => row.name)).toEqual(A.map(A.drop(records, 14), (record) => record.name))
  const kept = yield* executor.query("SELECT identifier FROM verification WHERE id = 'kept'").pipe(Effect.orDie)
  expect(kept).toEqual([{ identifier: "made before" }])

  yield* appliedFrom({ executor, dir })
  const again = yield* ledger(executor)
  expect(again).toEqual(after)
})

const pascalMigration = "20261203181724_0016_pascal_case_literals"
const beforePascal = [...folders, "20261203151250_0015_reader_settings"]

/** Migrate populated pre-PascalCase rows with the same ledger and D1 executor as deploy. */
const populatedPascalCutover = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  never,
  Scope.Scope | FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const source = yield* path.fromFileUrl(migrations).pipe(Effect.orDie)
  const prior = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-before-pascal-" }).pipe(Effect.orDie)
  for (const folder of beforePascal) {
    const target = path.join(prior, folder)
    yield* fs.makeDirectory(target).pipe(Effect.orDie)
    yield* fs
      .copyFile(path.join(source, folder, "migration.sql"), path.join(target, "migration.sql"))
      .pipe(Effect.orDie)
  }

  const executor = yield* freshExecutor()
  yield* appliedFrom({ executor, dir: prior })
  const fixturePath = yield* path
    .fromFileUrl(new URL("./fixtures/pascal-literals-before.sql", import.meta.url))
    .pipe(Effect.orDie)
  const fixture = yield* fs.readFileString(fixturePath).pipe(Effect.orDie)
  yield* executor.batch([fixture]).pipe(Effect.orDie)

  yield* appliedFrom({ executor, dir: source })
  const applied = yield* ledger(executor)
  expect(A.map(A.take(applied, beforePascal.length + 1), (row) => row.name)).toEqual([...beforePascal, pascalMigration])

  const checks = yield* executor
    .query(`
    SELECT
      (SELECT role FROM member) = 'editor' AS authRole,
      (SELECT status = 'TakenBack' AND draftStanding = 'Removed'
          AND json_extract(headJson, '$.kind') = 'Csv'
          AND json_extract(headJson, '$.notes[0].kind') = 'BlankRows'
          AND json_extract(headJson, '$.notes[0].level') = 'Warning'
          AND json_extract(headJson, '$.notes[0].message') = 'low'
          AND json_extract(headJson, '$.notes[0].rows[0]') = 2
          AND json_extract(headJson, '$.columns[1].label') = 'format'
          AND json_extract(choicesJson, '$[0].field') = 'name'
          AND json_extract(choicesJson, '$[0].by') = 'Person'
          AND json_extract(takenBackJson, '$[0].kind') = 'Undo'
          AND json_extract(takenBackJson, '$[0].by') = 'person'
          AND json_extract(draftUploadJson, '$.kind') = 'Upload'
          AND json_extract(draftUploadJson, '$.action') = 'UploadedAFile'
          AND json_extract(draftUploadJson, '$.detail') = 'Uploaded a file'
        FROM importDraft) AS draft,
      (SELECT json_extract(headJson, '$.kind') = 'Xlsx'
          AND json_extract(headJson, '$.notes[0].kind') = 'NotesNotKept'
          AND json_extract(headJson, '$.notes[0].level') = 'Info'
          AND json_extract(headJson, '$.notes[0].message') = 'onlyHiddenSheetsHaveData'
          AND json_extract(headJson, '$.sheet') = 'onlyHiddenSheetsHaveData'
          AND json_extract(headJson, '$.columns[2].label') = 'kind'
        FROM importUpload) AS upload,
      (SELECT json_extract(rowsJson, '$[0].rowNumber') = 2
          AND json_extract(rowsJson, '$[0].cells[0].text') = 'text'
          AND json_extract(rowsJson, '$[0].cells[1].text') = 'warning'
          AND json_extract(rowsJson, '$[0].cells[1].shown') = 'number'
          AND json_extract(rowsJson, '$[0].cells[2].text') = 'components'
        FROM importChunk) AS fileCells,
      (SELECT json_extract(rowsJson, '$[0].rowNumber') = 2
          AND json_extract(rowsJson, '$[0].cells[0].text') = 'mostData'
          AND json_extract(rowsJson, '$[0].cells[1].text') = 'onlyHiddenSheetsHaveData'
          AND json_extract(rowsJson, '$[0].cells[1].shown') = 'date'
          AND json_extract(rowsJson, '$[0].cells[2].text') = 'xlsx'
        FROM importUploadChunk) AS pendingCells,
      (SELECT json_extract(decisionJson, '$.stored') = 'Replace'
          AND json_extract(decisionJson, '$.edits.name') = 'keep' FROM importDecision) AS decision,
      (SELECT kind = 'Category' AND madeBy = 'Model' AND confidence = 'Medium'
          AND fromValue = 'supplies' AND toValue = 'Components' AND basis = 'low'
        FROM importSuggestion) AS suggestion,
      (SELECT outcome = 'NotImported' AND decidedBy = 'Nobody' AND reason = 'person' FROM importOutcome) AS outcome,
      (SELECT outcome = 'TakenBack' AND json_extract(decidedBy, '$.kind') = 'Nobody' FROM importOutcomeRow) AS outcomeRow,
      (SELECT source = 'Rule' AND decidedBy = 'Person' AND how = 'AcceptedProposal' AND confidence = 'Medium'
          AND fromValue = 'low' AND toValue = 'rule' FROM importChange) AS change,
      (SELECT how = 'Typed' AND json_extract(change, '$.how') = 'Typed' AND json_extract(change, '$.to') = 'person'
        FROM importChangeRow) AS changeRow,
      (SELECT list = 'Sets' AND json_type(piece, '$[0].json') = 'text'
          AND json_extract(json_extract(piece, '$[0].json'), '$.stored') = 'Keep'
        FROM importWriteList) AS writeList,
      (SELECT count(*) = 5 FROM importDraftFact WHERE
        (kind = 'Fact' AND seq = 1 AND json_extract(payload, '$.standing') = 'Removed')
        OR (kind = 'Fact' AND seq = 2 AND json_extract(json_extract(payload, '$.flags'), '$.stored') = 'Keep')
        OR (kind = 'Fact' AND seq = 3 AND json_extract(json_extract(payload, '$.columns'), '$.name.kind') = 'Column')
        OR (kind = 'Fact' AND seq = 4 AND json_extract(json_extract(payload, '$.patch'), '$[0].kind') = 'Stored'
          AND json_extract(json_extract(payload, '$.patch'), '$[0].choice') = 'Replace'
          AND json_extract(json_extract(payload, '$.patch'), '$[1].value') = 'replace')
        OR (kind = 'Act' AND seq = 2 AND json_extract(json_extract(payload, '$.flags'), '$.stored') = 'Replace')
      ) AS journal,
      (SELECT count(*) = 2 FROM importDecisionHistory
        WHERE json_extract(json_extract(payload, '$.entry.flags'), '$.stored') = 'Keep'
          AND json_extract(payload, '$.entry.label') = 'cut'
          AND json_extract(payload, '$.under.next.flags') = '{"stored":"keep"}'
          AND json_extract(payload, '$.under.next.flagsSize') = 17
          AND ((position = 0 AND json_extract(payload, '$.under.below') = 'Cut')
            OR (position = 1 AND json_extract(payload, '$.under.below') = '1:0:3:2:4:2:anas1Keep{}cut'))
      ) AS history,
      (SELECT json_extract(payload, '$.kind') = 'Stored' FROM importDraftTakenBack) AS takenBack,
      (SELECT category = 'Components' AND rowid = 41 AND uom = 'EA' FROM item) AS item,
      (SELECT category = 'RawMaterials' AND revisionAfter = 2 FROM importReplaced) AS replaced,
      (SELECT json_extract(fields, '$.category') = 'Supplies' AND json_extract(fields, '$.stocking.kind') = 'Active'
          AND json_extract(fields, '$.name') = 'components' FROM itemRow) AS itemRow,
      (SELECT json_extract(fields, '$.category') = 'FinishedGoods'
          AND json_extract(fields, '$.stocking.kind') = 'Discontinued' FROM itemRowCopy) AS itemCopy,
      (SELECT json_extract(payload, '$[0].status') = 'Ready'
          AND json_extract(payload, '$[0].name') = 'components'
          AND json_extract(payload, '$[0].item.category') = 'Packaging'
          AND json_extract(payload, '$[0].item.stocking.kind') = 'Inactive'
          AND json_extract(payload, '$[0].changes[0].change.how') = 'AcceptedProposal'
          AND json_extract(payload, '$[0].changes[0].change.source') = 'Model'
          AND json_extract(payload, '$[0].changes[0].change.confidence') = 'Low'
          AND json_extract(payload, '$[0].changes[0].change.to') = 'components'
          AND json_extract(payload, '$[1].status') = 'NotImported'
          AND json_extract(payload, '$[1].decidedBy.kind') = 'Person'
        FROM confirmPlanPiece WHERE kind = 'Rows') AS plan,
      (SELECT json_extract(payload, '$[0].itemId') = 'item' FROM confirmPlanPiece WHERE kind = 'Replacements')
        AS replacements,
      (SELECT count(*) = 1 FROM confirmPlan WHERE shown = 'shown' AND digest = 'digest') AS digest,
      (SELECT count(*) = 0 FROM sqlite_master WHERE name IN ('modelCall', 'modelCall_org')) AS modelCall,
      (SELECT action = 'AddedPerson' AND detail = 'Added a person' FROM activity) AS activity,
      (SELECT action = 'TookBackAnImport' AND detail = 'keep' FROM importLineRow) AS batchActivity
  `)
    .pipe(Effect.orDie)
  expect(checks).toEqual([
    {
      authRole: 1,
      draft: 1,
      upload: 1,
      fileCells: 1,
      pendingCells: 1,
      decision: 1,
      suggestion: 1,
      outcome: 1,
      outcomeRow: 1,
      change: 1,
      changeRow: 1,
      writeList: 1,
      journal: 1,
      history: 1,
      takenBack: 1,
      item: 1,
      replaced: 1,
      itemRow: 1,
      itemCopy: 1,
      plan: 1,
      replacements: 1,
      digest: 1,
      modelCall: 1,
      activity: 1,
      batchActivity: 1
    }
  ])

  const search = yield* executor
    .query("SELECT rowid, itemId FROM itemSearch WHERE itemSearch MATCH 'Searchable'")
    .pipe(Effect.orDie)
  expect(search).toEqual([{ rowid: 41, itemId: "item" }])
  const foreignKeys = yield* executor.query("PRAGMA foreign_key_check").pipe(Effect.orDie)
  expect(foreignKeys).toEqual([])

  const refused = yield* Effect.isFailure(executor.batch(["UPDATE item SET category = 'components'"]))
  expect(refused).toBe(true)
  yield* appliedFrom({ executor, dir: source })
  const reapplied = yield* ledger(executor)
  expect(reapplied).toEqual(applied)
}, Effect.scoped)

layer(NodeServices.layer, { timeout: "120 seconds" })(
  "the migrations re-housed into folders, on Alchemy's ledger",
  (it) => {
    it.effect("migrates the legacy stored vocabulary and keeps the rows it describes", populatedPascalCutover, 120_000)

    it.effect(
      "hold the very files the flat folder held",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, FileSystem.FileSystem | Path.Path> {
        const path = yield* Path.Path
        const dir = yield* path.fromFileUrl(migrations).pipe(Effect.orDie)
        // The fourteen come first; a migration written later sorts after them and is not this test's.
        const records = yield* readMigrationRecords(dir).pipe(Effect.map(A.take(14)), Effect.orDie)
        expect(A.map(records, (record) => record.name)).toEqual(folders)
        expect(A.map(records, (record) => record.hash)).toEqual(hashes)
      })
    )

    it.effect(
      "carry production's ledger at v0.7.0 (0001 to 0008) over: eight renamed, six applied, none run again",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope | FileSystem.FileSystem | Path.Path> {
        yield* fromFlat(8)
      }, Effect.scoped),
      120_000
    )

    it.effect(
      "carry staging's ledger at the commit before (0001 to 0014) over: fourteen renamed, none run again",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope | FileSystem.FileSystem | Path.Path> {
        yield* fromFlat(14)
      }, Effect.scoped),
      120_000
    )
  }
)
