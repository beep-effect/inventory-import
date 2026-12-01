/**
 * Storage for imports: the staged file, what each confirm did with each row, the items it created, and taking a
 * confirm back. SQL lives here only; every statement filters on the organization, and goes through a Schema both ways
 * (`SqlSchema` for a read, `D1.statement` from @beep/d1 for a write). The rules not to break: a confirm is the only
 * statement that adds to `item` (and keeps a copy of each item it replaces, in `importReplaced`), and a take-back the
 * only one that deletes from it or puts a replaced item back; each is one atomic batch whose
 * every statement checks the same condition (the import is still open; the confirm is still in force), so a second
 * press, a retry or another tab writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"

import { changeFromStored } from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import type { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Instant } from "@inventory/kernel/Text"

import { ChangeInsert, storedChange } from "./internal/changeInsert.ts"
import { columnsOf } from "./internal/importColumns.ts"
import { confirmOf } from "./internal/importConfirm.ts"
import { failedOf } from "./internal/importFailed.ts"
import { listsOf } from "./internal/importLists.ts"
import { readsOf } from "./internal/importReads.ts"
import { removingOf } from "./internal/importRemoving.ts"
import { Acting, ItemInsert, OutcomeInsert, optionalPart } from "./internal/importRows.ts"
import { stagedOf } from "./internal/importStaged.ts"
import { takeBackOf } from "./internal/importTakeBack.ts"
import { uploadsOf } from "./internal/importUploads.ts"
import { storedItem } from "./internal/itemRow.ts"
import { jsonPieces } from "./internal/pieces.ts"
import { storageRefused } from "./internal/storage.ts"

const RowsJson = StagedRow.pipe(S.Array, S.fromJsonString)
const DecisionJson = S.fromJsonString(RowDecision)
const ChoicesJson = MappingChoice.pipe(S.Array, S.fromJsonString)
const MovesJson = ColumnMove.pipe(S.Array, S.fromJsonString)
const TakenBackJson = MatchTakeBack.pipe(S.Array, S.fromJsonString)
// One stored item a question to the review read, at its revision.
class ItemRead extends S.Opaque<ItemRead, { readonly brand: unique symbol }>()(
  S.Struct({ id: ItemId, revision: S.Int })
) {}
// One of the import's created rows a question to the review read, by row and part.
class CreatedRead extends S.Opaque<CreatedRead, { readonly brand: unique symbol }>()(
  S.Struct({ rowNumber: S.Int, part: S.Int })
) {}
const IdList = S.String.pipe(S.Array, S.fromJsonString).annotate({
  description: "Ids or keys bound as one JSON parameter and read with json_each"
})

/** The organization and id a statement uses to find one import. */
export class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, id: S.String }).annotate({
    description: "One row of one organization, by id"
  })
) {}
/** The SQL parameters bound by the import scope. */
export declare namespace Scope {
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly id: string
  }
}
const Ids = S.Array(S.Struct({ id: S.String })).annotate({ description: "The ids a write returned" })
const Count = S.Array(S.Struct({ n: S.Int })).annotate({ description: "One COUNT(*)" })

// One decision as it travels to SQL: the row it is for, and the decision as the JSON `importDecision` stores.
class DecisionEntry extends S.Opaque<DecisionEntry, { readonly brand: unique symbol }>()(
  S.Struct({ rowId: S.String, json: DecisionJson })
) {}

// The pieces the long lists travel in (`internal/pieces.ts`): as many values as a statement reads well, and never more
// bytes than a bound value may have.
const textPieces = jsonPieces({ of: S.String, most: 5000 })
const itemReadPieces = jsonPieces({ of: ItemRead, most: 5000 })
const createdReadPieces = jsonPieces({ of: CreatedRead, most: 5000 })
const decisionEntryPieces = jsonPieces({ of: DecisionEntry, most: 2000 })
const itemPieces = jsonPieces({ of: ItemInsert, most: chunkRows })
const outcomePieces = jsonPieces({ of: OutcomeInsert, most: chunkRows })
const changePieces = jsonPieces({ of: ChangeInsert, most: chunkRows })

/** Decisions as they travel to SQL, in pieces. */
const decisionPieces = (set: Readonly<Record<string, RowDecision>>) =>
  decisionEntryPieces(
    A.map(R.toEntries(set), ([rowId, json]) => DecisionEntry.make({ rowId, json }, { disableChecks: true }))
  )

class StoredChangeRow extends S.Opaque<StoredChangeRow, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportId,
    fileName: S.String,
    rowNumber: S.Int,
    part: optionalPart(S.Int),
    sku: S.String,
    ...storedChange,
    decidedByName: S.OptionFromNullOr(S.String),
    createdAt: Instant,
    takenBack: S.BooleanFromBit
  }).annotate({
    description: "The flat columns read from an import change"
  })
) {}

const ChangeRow = StoredChangeRow.pipe(
  S.decodeTo(S.toType(ChangeRecord), {
    decode: SchemaGetter.transform((row) =>
      ChangeRecord.make({
        ...Struct.pick(row, [
          "importId",
          "fileName",
          "rowNumber",
          "part",
          "sku",
          "decidedByName",
          "createdAt",
          "takenBack"
        ]),
        change: changeFromStored(row)
      })
    ),
    encode: SchemaGetter.forbiddenEncoding
  }),
  S.annotate({
    description:
      "A changed value as stored, with its part (0 for a row that is one item) and whether its item was taken back as 0 or 1"
  })
)

// A confirm as importBatch stores it. Historical rows can have only half of the take-back stamp.
const batchColumns = {
  id: ConfirmId,
  confirmedByName: S.String,
  confirmedAt: Instant,
  created: S.Int,
  updated: S.Int,
  already: S.Int,
  notImported: S.Int,
  takeBackId: S.OptionFromNullOr(S.String),
  removed: S.Int,
  restored: S.Int,
  kept: S.Int
}
class BatchRow extends S.Opaque<BatchRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...batchColumns,
    takenBackByName: S.OptionFromNullOr(S.String),
    takenBackAt: S.OptionFromNullOr(Instant)
  }).pipe(
    S.decodeTo(
      S.toType(
        S.Struct({
          ...batchColumns,
          attribution: S.Option(S.Struct({ by: S.String, at: Instant })),
          confirmed: ImportEvent.cases.Confirmed
        })
      ),
      {
        decode: SchemaGetter.transform(({ takenBackByName, takenBackAt, ...row }) => ({
          ...row,
          attribution: O.all({ by: takenBackByName, at: takenBackAt }),
          // The history's event of this confirm, made with its checks.
          confirmed: ImportEvent.cases.Confirmed.make({
            batchId: row.id,
            by: row.confirmedByName,
            at: row.confirmedAt,
            created: row.created,
            updated: row.updated,
            already: row.already,
            notImported: row.notImported
          })
        })),
        encode: SchemaGetter.forbiddenEncoding
      }
    ),
    S.annotate({
      description: "One confirm of an import, its event in the history, and its take-back when there was one"
    })
  )
) {}

const now = DateTime.now
const acting = (actor: Member) => ({ org: actor.organizationId, actor: actor.id, name: actor.name })

class UploadScope extends S.Opaque<UploadScope, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, actor: MemberId, id: S.String })
) {}

// What a judgement of the decisions read (a match's, a save's, a confirm's), counted; the keys it looked up, the
// items it found (each with its revision), the import's created rows and its suggestions are the write's lists.
// `asked` 0 when the file's review was not asked: nothing was read, nothing is checked, no list is put.
export class ItemsGuard extends S.Opaque<ItemsGuard, { readonly brand: unique symbol }>()(
  S.Struct({
    write: S.String,
    asked: S.BooleanFromBit,
    found: S.Int,
    createdCount: S.Int,
    suggestionCount: S.Int
  })
) {}
/** `ItemsGuard` as a statement binds it. */
export declare namespace ItemsGuard {
  export interface Encoded {
    readonly write: string
    readonly asked: 0 | 1
    readonly found: number
    readonly createdCount: number
    readonly suggestionCount: number
  }
}

// One save: the rows it sets and clears are its lists.
class SaveWrite extends S.Opaque<SaveWrite, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, id: S.String, choices: S.String, ...ItemsGuard.fields })
) {}

class ReopenRequest extends S.Opaque<ReopenRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting,
    id: S.String,
    activity: S.String,
    detail: S.String,
    at: D1Instant
  })
) {}

class RemoveRequest extends S.Opaque<RemoveRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting,
    id: S.String,
    activity: S.String,
    detail: S.String,
    at: D1Instant
  })
) {}

class MatchRequest extends S.Opaque<MatchRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting,
    id: S.String,
    revision: S.Int,
    before: S.String,
    activity: S.String,
    detail: S.String,
    at: D1Instant
  })
) {}

class CommitScope extends S.Opaque<CommitScope, { readonly brand: unique symbol }>()(
  S.Struct({ ...Acting, id: S.String, batch: S.String, at: D1Instant })
) {}

class TakeBackScope extends S.Opaque<TakeBackScope, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting,
    id: S.String,
    takeBack: S.String,
    confirms: IdList,
    at: D1Instant
  })
) {}

// What every part of the store in `internal/` is handed: the schemas above (a named struct stays in this file) and
// what cuts a list into pieces.
const shared = {
  RowsJson,
  DecisionJson,
  ChoicesJson,
  MovesJson,
  TakenBackJson,
  ItemRead,
  CreatedRead,
  Scope,
  Ids,
  Count,
  DecisionEntry,
  ChangeInsert,
  textPieces,
  itemReadPieces,
  createdReadPieces,
  itemPieces,
  outcomePieces,
  changePieces,
  decisionPieces,
  ChangeRow,
  BatchRow,
  now,
  acting,
  UploadScope,
  ItemsGuard,
  SaveWrite,
  ReopenRequest,
  RemoveRequest,
  MatchRequest,
  CommitScope,
  TakeBackScope
}

/** What a part of the store is handed: the shared schemas and the layer's clients. */
export type ImportStoreKit = typeof shared & {
  readonly sql: SqlClient.SqlClient
  readonly batch: D1Shape["batch"]
  readonly run: D1Shape["run"]
  readonly random: SecureRandom.SecureRandom["Service"]
}

/**
 * What every part of the store is handed, built from the layer's clients: the shared schemas, SQL, D1's batch and run,
 * and randomness. `ImportStoreD1` builds its parts on it, and so does an adapter that reads with the same statements
 * (`TakeBackPreviewStoreD1`), so a statement is defined once.
 */
export const importStoreKit: Effect.Effect<
  ImportStoreKit,
  never,
  SqlClient.SqlClient | D1 | SecureRandom.SecureRandom
> = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const d1 = yield* D1
  const { batch, run } = d1
  const random = yield* SecureRandom.SecureRandom
  return { ...shared, sql, batch, run, random }
})

/** `ImportStore` on D1: every statement as it was, each write one atomic batch. */
export const ImportStoreD1 = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const kit = yield* importStoreKit
    const reads = readsOf(kit)
    const { findDraft, findChanges, findOutcomes, findItems, findUploadRow } = reads
    const uploads = uploadsOf({
      ...kit,
      ...reads
    })
    const staged = stagedOf({ ...kit, ...reads })
    const lists = listsOf({ ...kit, ...reads })
    const removing = removingOf({ ...kit, stillOpen: uploads.stillOpen })
    const columns = columnsOf({
      ...kit,
      ...reads,
      ...lists,
      decisions: staged.decisions
    })
    const confirming = confirmOf({ ...kit, ...lists })
    const takeBacks = takeBackOf({ ...kit, ...reads })
    const failings = failedOf(kit)

    const beginUpload: ImportStoreShape["beginUpload"] = uploads.beginUpload
    const findUpload: ImportStoreShape["findUpload"] = dual(
      2,
      Effect.fn("Imports.findUpload")(function* (
        self: string,
        actor: Member
      ): Effect.fn.Return<O.Option<Upload>, StorageUnavailable> {
        return yield* findUploadRow({ org: actor.organizationId, actor: actor.id, id: self }).pipe(
          storageRefused({ step: "Imports.findUpload", during: "read" })
        )
      })
    )
    const putChunk: ImportStoreShape["putChunk"] = uploads.putChunk
    const uploadChunks: ImportStoreShape["uploadChunks"] = uploads.uploadChunks
    const finishUpload: ImportStoreShape["finishUpload"] = uploads.finishUpload
    const discardUpload: ImportStoreShape["discardUpload"] = uploads.discardUpload
    const table: ImportStoreShape["table"] = staged.table
    const storedAmong: ImportStoreShape["storedAmong"] = columns.storedAmong
    const fixed: ImportStoreShape["fixed"] = dual(
      2,
      Effect.fn("Imports.fixed")(function* (
        self: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<{ readonly rows: number; readonly cells: number }, StorageUnavailable> {
        return yield* columns
          .findFixed(Scope.make({ org: organizationId, id: self }, { disableChecks: true }))
          .pipe(storageRefused({ step: "Imports.fixed", during: "read" }))
      })
    )
    const commit: ImportStoreShape["commit"] = confirming.commit
    const takeBack: ImportStoreShape["takeBack"] = takeBacks.takeBack
    const failed: ImportStoreShape["failed"] = failings.failed
    const confirmFailed: ImportStoreShape["confirmFailed"] = failings.confirmFailed
    const history: ImportStoreShape["history"] = takeBacks.history
    const takeBackState: ImportStoreShape["takeBackState"] = takeBacks.takeBackState
    const takeBackCounts: ImportStoreShape["takeBackCounts"] = takeBacks.takeBackCounts
    const decisions: ImportStoreShape["decisions"] = staged.decisions
    const decide: ImportStoreShape["decide"] = lists.decide
    const reopen: ImportStoreShape["reopen"] = lists.reopen
    const listOpen: ImportStoreShape["listOpen"] = lists.listOpen
    const listPast: ImportStoreShape["listPast"] = lists.listPast
    const remove: ImportStoreShape["remove"] = removing.remove
    const choices: ImportStoreShape["choices"] = columns.choices
    const moves: ImportStoreShape["moves"] = columns.moves
    const takenBack: ImportStoreShape["takenBack"] = columns.takenBack
    const matchColumn: ImportStoreShape["matchColumn"] = columns.matchColumn
    const createdRows: ImportStoreShape["createdRows"] = columns.createdRows
    const changes: ImportStoreShape["changes"] = Effect.fn("Imports.changes")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<ChangeRecord>, StorageUnavailable> {
      return yield* findChanges(organizationId).pipe(storageRefused({ step: "Imports.changes", during: "read" }))
    })
    const find: ImportStoreShape["find"] = dual(
      2,
      Effect.fn("Imports.find")(function* (
        self: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<O.Option<Draft>, StorageUnavailable> {
        return yield* findDraft(Scope.make({ org: organizationId, id: self }, { disableChecks: true })).pipe(
          storageRefused({ step: "Imports.find", during: "read" })
        )
      })
    )
    const outcomes: ImportStoreShape["outcomes"] = dual(
      2,
      Effect.fn("Imports.outcomes")(function* (
        self: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<RowOutcome>, StorageUnavailable> {
        return yield* findOutcomes(Scope.make({ org: organizationId, id: self }, { disableChecks: true })).pipe(
          storageRefused({ step: "Imports.outcomes", during: "read" })
        )
      })
    )
    const items: ImportStoreShape["items"] = Effect.fn("Imports.items")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<StoredItem>, StorageUnavailable> {
      return yield* findItems(organizationId).pipe(
        Effect.map(A.map(storedItem)),
        storageRefused({ step: "Imports.items", during: "read" })
      )
    })

    return ImportStore.of({
      beginUpload,
      findUpload,
      putChunk,
      uploadChunks,
      finishUpload,
      discardUpload,
      table,
      storedAmong,
      fixed,
      commit,
      takeBack,
      failed,
      confirmFailed,
      history,
      takeBackState,
      takeBackCounts,
      decisions,
      decide,
      reopen,
      listOpen,
      listPast,
      remove,
      choices,
      moves,
      takenBack,
      matchColumn,
      createdRows,
      changes,
      find,
      outcomes,
      items
    })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))
