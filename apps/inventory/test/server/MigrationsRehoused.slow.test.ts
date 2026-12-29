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
 * The migration that dropped the import's old tables is checked the same way: stopped before it, filled with rows of
 * every kind those tables held, and migrated on. Every row of a table that stays is there as it was, and the past
 * imports, each import's result and Activity answer the same.
 *
 * The migration that brings the change log is applied to a database that holds items: they get no entry, and a build of
 * the copy reads them from the item rows.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { SqlExecutor } from "@alchemy.run/sql/Migrations"
import { ALCHEMY_DEFAULT_TABLE, readMigrationRecords } from "@alchemy.run/sql/Migrations"

import { withStatics } from "@beep/schema/SchemaUtils"

import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { ComparisonCopyMemory } from "@inventory/catalog-domain/Comparison/ComparisonCopy.memory"
import { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { ReconciliationMemory } from "@inventory/catalog-domain/Comparison/Reconciliation.memory"
import { relayAll } from "@inventory/catalog-domain/Comparison/Relay.rules"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { ChangeLogD1 } from "@inventory/catalog-host/ChangeLogD1"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { ImportLinesFromCatalogD1 } from "@inventory/model-app/CatalogHost"

import { itemRowStored } from "./support/itemRows.ts"
import { appliedFrom, databaseBefore, foldersOnly, freshExecutor, migrations } from "./support/migrations.ts"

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
/** The migration that drops the tables the import's old writer kept, and makes `importDraft` again without its columns. */
const oldTablesGone = "20261226225348_old_import_tables_gone"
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
  const prior = yield* foldersOnly(beforePascal)

  const executor = yield* freshExecutor()
  yield* appliedFrom({ executor, dir: prior })
  const fixturePath = yield* path
    .fromFileUrl(new URL("./fixtures/pascal-literals-before.sql", import.meta.url))
    .pipe(Effect.orDie)
  const fixture = yield* fs.readFileString(fixturePath).pipe(Effect.orDie)
  yield* executor.batch([fixture]).pipe(Effect.orDie)

  // The rows of the old tables are read before the migration that drops them.
  const records = yield* readMigrationRecords(source).pipe(Effect.orDie)
  const holdingAll = yield* foldersOnly(
    A.takeWhile(
      A.map(records, (record) => record.name),
      (name) => name !== oldTablesGone
    )
  )
  yield* appliedFrom({ executor, dir: holdingAll })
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
      (SELECT count(*) = 0 FROM importWriteList) AS writeList,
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
      (SELECT count(*) = 0 FROM itemRow) AS itemRow,
      (SELECT count(*) = 0 FROM itemRowCopy) AS itemCopy,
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
      // A stored list lives only inside its own batch: the migration that takes two unwritten names out of the table's
      // check makes the table again and copies no row.
      writeList: 1,
      journal: 1,
      history: 1,
      takenBack: 1,
      item: 1,
      replaced: 1,
      // The model's rows and their copies are emptied by the migration that gives a row its creation and revision:
      // ItemRows writes them again from the model's history.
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
  const all = yield* ledger(executor)
  expect(A.take(all, applied.length)).toEqual(applied)
  expect(A.map(all, (row) => row.name)).toEqual(A.map(records, (record) => record.name))
  const keysAfter = yield* executor.query("PRAGMA foreign_key_check").pipe(Effect.orDie)
  expect(keysAfter).toEqual([])
  yield* appliedFrom({ executor, dir: source })
  const reapplied = yield* ledger(executor)
  expect(reapplied).toEqual(all)
}, Effect.scoped)

/** A table or an index, by its name. */
class NamedRow extends S.Opaque<NamedRow, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String.pipe(S.annotateKey({ description: "The table's or the index's name" })) }).annotate({
    description: "One row of sqlite_master, or of an index list"
  })
) {
  static readonly Collection = S.Array(NamedRow).pipe(
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}

const namesOf = Effect.fnUntraced(function* (input: {
  readonly executor: SqlExecutor
  readonly query: string
}): Effect.fn.Return<ReadonlyArray<string>> {
  const rows = yield* input.executor
    .query(input.query)
    .pipe(Effect.flatMap(NamedRow.Collection.decodeUnknownEffect), Effect.orDie)
  return A.map(rows, (row) => row.name)
})

/** One step of a query plan, as SQLite explains it. */
class PlanRow extends S.Opaque<PlanRow, { readonly brand: unique symbol }>()(
  S.Struct({
    detail: S.String.pipe(S.annotateKey({ description: "What the step reads, and by which index" }))
  }).annotate({ description: "One step of a query plan" })
) {
  static readonly Collection = S.Array(PlanRow).pipe(
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}

/** The catalog's tables that stay, each of which the fixture fills. */
const living = [
  "confirmPlan",
  "confirmPlanPiece",
  "importBatchRow",
  "importChangeRow",
  "importChunk",
  "importDecision",
  "importDecisionHistory",
  "importDraft",
  "importDraftFact",
  "importDraftTakenBack",
  "importFileRow",
  "importLineRow",
  "importOutcomeRow",
  "importSuggestion",
  "importUpload",
  "importUploadChunk",
  "itemRow",
  "itemRowCopy",
  "itemRowSearch",
  "projectionMarker",
  "teamChannel"
]

/** The tables the migration drops, with the tables SQLite keeps for the search over the old items. */
const dropped = [
  "importBatch",
  "importChange",
  "importOutcome",
  "importReplaced",
  "importWriteList",
  "item",
  "itemSearch",
  "itemSearch_config",
  "itemSearch_content",
  "itemSearch_data",
  "itemSearch_docsize",
  "itemSearch_idx"
]

/** Every table of the database but SQLite's own, D1's own and Alchemy's ledger. */
const tablesIn = (executor: SqlExecutor) =>
  namesOf({
    executor,
    query: `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'
      AND name <> '${ALCHEMY_DEFAULT_TABLE}' ORDER BY name`
  })

/** The columns of `importDraft` the old writer alone needed. */
const goneColumns = ["status", "revision", "importedBy", "importedAt"]

/** Every row of the tables named, those of `importDraft` with their rowid and without the four columns that go. */
const rowsIn = Effect.fnUntraced(function* (input: {
  readonly executor: SqlExecutor
  readonly tables: ReadonlyArray<string>
}): Effect.fn.Return<Record<string, ReadonlyArray<unknown>>> {
  const rows = yield* Effect.forEach(
    input.tables,
    (table) =>
      input.executor
        .query(table === "importDraft" ? "SELECT rowid AS rowId, * FROM importDraft" : `SELECT * FROM "${table}"`)
        .pipe(
          Effect.map((found): readonly [string, ReadonlyArray<unknown>] => [
            table,
            table === "importDraft" ? A.map(found, Struct.omit(goneColumns)) : found
          ]),
          Effect.orDie
        ),
    { concurrency: 1 }
  )
  return R.fromEntries(rows)
})

const imports = A.makeBy(7, (index) => ImportId.make(`10000000-0000-4000-8000-00000000000${index + 1}`))
const prairie = OrganizationId.make("org_prairie")

/** The reads behind the past list, the Result step and Activity, as the app builds them. */
const screens = Layer.mergeAll(
  ImportListStoreD1,
  ImportResultStoreD1,
  AuditTrailStoreD1.pipe(Layer.provide([ImportLinesFromCatalogD1, SecureRandom.layerWebCrypto]))
)

/** What the past list, each import's Result step and history, and Activity answer. */
const answers = Effect.gen(function* () {
  const lists = yield* ImportListStore
  const results = yield* ImportResultStore
  const trail = yield* AuditTrailStore
  const past = yield* lists.past(PastImportListQuery.make({ organizationId: prairie, limit: O.none() }))
  const changes = yield* lists.changes(prairie)
  const each = yield* Effect.forEach(
    imports,
    Effect.fnUntraced(function* (importId): Effect.fn.Return<Record<string, unknown>, StorageUnavailable> {
      const asked = { importId, organizationId: prairie }
      const latest = yield* results.latest(asked)
      const history = yield* results.history(asked)
      const outcomes = yield* results.outcomes({ ...asked, after: undefined, take: 50 })
      return { latest, history, outcomes }
    }),
    { concurrency: 1 }
  )
  const activity = yield* trail.recent(prairie)
  const count = yield* trail.count(prairie)
  return { past, changes, each, activity, count }
}).pipe(Effect.orDie)

/** How SQLite reads the organization's open imports, newest first. */
const openListPlan = Effect.fnUntraced(function* (executor: SqlExecutor): Effect.fn.Return<ReadonlyArray<string>> {
  const steps = yield* executor
    .query(
      `EXPLAIN QUERY PLAN SELECT id FROM importDraft
        WHERE organizationId = 'org_prairie' AND draftStanding = 'Open' ORDER BY createdAt DESC, id DESC`
    )
    .pipe(Effect.flatMap(PlanRow.Collection.decodeUnknownEffect), Effect.orDie)
  return A.map(steps, (step) => step.detail)
})

/** A database holding every kind of row the old tables held, before and after the migration that drops them. */
const oldTablesDropped = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  never,
  Scope.Scope | FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { executor, services } = yield* databaseBefore(oldTablesGone)
  const rows = yield* path
    .fromFileUrl(new URL("./fixtures/old-import-tables.sql", import.meta.url))
    .pipe(Effect.flatMap(fs.readFileString), Effect.orDie)
  yield* executor.batch([rows]).pipe(Effect.orDie)

  const tablesBefore = yield* tablesIn(executor)
  const staying = A.filter(tablesBefore, (table) => !A.contains(dropped, table))
  expect(tablesBefore.length - staying.length).toBe(dropped.length)
  const stored = yield* rowsIn({ executor, tables: staying })
  const oldRows = yield* rowsIn({ executor, tables: A.take(dropped, 6) })
  const readers = yield* Layer.build(screens.pipe(Layer.provide(Layer.succeedContext(services))))
  const answered = yield* answers.pipe(Effect.provideContext(readers))
  const planBefore = yield* openListPlan(executor)
  // Nothing below passes on an empty table: each table that goes holds a row, and each of the catalog's that stays.
  expect(R.keys(R.filter(oldRows, A.isReadonlyArrayEmpty))).toEqual([])
  expect(R.keys(R.filter(stored, A.isReadonlyArrayNonEmpty))).toEqual(expect.arrayContaining(living))

  const source = yield* path.fromFileUrl(migrations).pipe(Effect.orDie)
  yield* appliedFrom({ executor, dir: source })

  const tablesAfter = yield* tablesIn(executor)
  // A table that a later migration adds is not this test's.
  expect(A.intersection(tablesAfter, tablesBefore)).toEqual(staying)
  const kept = yield* rowsIn({ executor, tables: staying })
  expect(kept).toEqual(stored)
  const keys = yield* executor.query("PRAGMA foreign_key_check").pipe(Effect.orDie)
  expect(keys).toEqual([])

  // The past list, every import's result and Activity say what they said. One line is the old side's count of a
  // take-back the model counted otherwise, and one the confirm of an import that only the old tables knew.
  const now = yield* answers.pipe(Effect.provideContext(readers))
  expect(now).toEqual(answered)
  expect(A.map(now.past.imports, (line) => [line.fileName, line.status, line.items])).toEqual([
    ["twice.csv", "Imported", 2],
    ["late.csv", "Imported", 2],
    ["replaced.csv", "Imported", 2],
    ["counts.csv", "TakenBack", 0],
    ["back.csv", "TakenBack", 0]
  ])
  expect(A.map(now.activity, (line) => line.detail)).toEqual([
    "open.csv: 2 rows staged, nothing imported yet",
    "Created 2 items from old-only.csv",
    "Created 1 items from twice.csv",
    "Created 1 items from twice.csv",
    "Same import of late.csv, now finished: created 2 items",
    "Created 2 items from late.csv",
    "Created 1 items and replaced 1 from replaced.csv",
    "counts.csv: removed 1 item, kept 1 that had changed since",
    "Created 2 items from counts.csv",
    "back.csv: removed 2 items",
    "Created 2 items from back.csv"
  ])

  // `importDraft` keeps the index of the open list, and the list is read as it was.
  const indexes = yield* namesOf({ executor, query: "SELECT name FROM pragma_index_list('importDraft') ORDER BY name" })
  expect(indexes).toEqual(["importDraft_standing", "sqlite_autoindex_importDraft_1"])
  const planAfter = yield* openListPlan(executor)
  expect(planAfter).toEqual(planBefore)
  expect(planAfter).toContain(
    "SEARCH importDraft USING INDEX importDraft_standing (organizationId=? AND draftStanding=?)"
  )
  // It keeps its checks and its references too: a standing nobody knows and a member of another organization.
  for (const refused of [
    "UPDATE importDraft SET draftStanding = 'Lost'",
    "UPDATE importDraft SET actorId = 'mem_elena'",
    "DELETE FROM importDraft"
  ]) {
    const failed = yield* Effect.isFailure(executor.batch([refused]))
    expect(failed, refused).toBe(true)
  }
}, Effect.scoped)

/** The migration that makes the change log, its triggers and a head for each organization that holds items. */
const changeLogMade = "20261229135259_change_log"

/** The feed over the database's own log, with the copy in memory. */
const feed = ReconciliationMemory.pipe(
  Layer.provideMerge(Layer.merge(ChangeLogD1, ComparisonCopyMemory)),
  Layer.provideMerge(Layer.merge(Digest.layerWebCrypto, SecureRandom.layerWebCrypto))
)

/** One item of Prairie's, stored as the app stored it before the log existed. */
const storedBefore = (sku: string) =>
  itemRowStored({
    organizationId: prairie,
    importId: "imp_before",
    member: "mem_marcus",
    sku,
    name: "Washer",
    category: "Supplies",
    unitCost: "0.40",
    version: "v1",
    sourcePart: 0,
    at: "2026-12-04T00:00:00.000Z"
  })

/** Items stored before the change log existed, and the copy built after. */
const storedBeforeTheLog = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  never,
  Scope.Scope | FileSystem.FileSystem | Path.Path
> {
  const path = yield* Path.Path
  const { executor, services } = yield* databaseBefore(changeLogMade)
  yield* Effect.forEach(["OLD-0001", "OLD-0002", "OLD-0003"], storedBefore, { concurrency: 1, discard: true }).pipe(
    Effect.provideContext(services),
    Effect.orDie
  )
  const dir = yield* path.fromFileUrl(migrations).pipe(Effect.orDie)
  yield* appliedFrom({ executor, dir })

  const entries = yield* executor.query("SELECT position FROM changeLogEntry").pipe(Effect.orDie)
  const heads = yield* executor
    .query("SELECT organizationId, position, acknowledged, length(source) AS sourceLength FROM changeLogHead")
    .pipe(Effect.orDie)
  expect(entries).toEqual([])
  expect(heads).toEqual([{ organizationId: prairie, position: 0, acknowledged: 0, sourceLength: 32 }])

  const readers = yield* Layer.build(feed.pipe(Layer.provide(Layer.succeedContext(services)))).pipe(Effect.orDie)
  const { cut, published } = yield* Effect.gen(function* () {
    const log = yield* ChangeLog
    const copies = yield* ComparisonCopy
    yield* relayAll({ take: 2 })
    return { cut: yield* log.cut(prairie), published: yield* copies.published(prairie) }
  }).pipe(Effect.provideContext(readers), Effect.orDie)
  expect(O.map(cut, (at) => at.count)).toEqual(O.some(3))
  expect(O.map(published, (copy) => copy.cut)).toEqual(cut)
}, Effect.scoped)

layer(NodeServices.layer, { timeout: "120 seconds" })(
  "the migrations re-housed into folders, on Alchemy's ledger",
  (it) => {
    it.effect("migrates the legacy stored vocabulary and keeps the rows it describes", populatedPascalCutover, 120_000)

    it.effect(
      "drops the import's old tables, and loses no row of another table and nothing a person reads",
      oldTablesDropped,
      120_000
    )

    it.effect(
      "gives items stored before the change log no entry, and a copy built from the item rows holds them all",
      storedBeforeTheLog,
      120_000
    )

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
