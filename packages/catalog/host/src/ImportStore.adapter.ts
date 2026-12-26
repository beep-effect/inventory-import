/**
 * Storage for imports: the staged file, what each confirm did with each row, the items it created, and taking a
 * confirm back. SQL lives here only; every statement filters on the organization, and goes through a Schema both ways
 * (`SqlSchema` over `Drizzle.query` for a read, `Drizzle.statement` from the D1 package for a write). The rules not to
 * break: a confirm is the only statement that adds to `item` (and keeps a copy of each item it replaces, in
 * `importReplaced`), and a take-back the only one that deletes from it or puts a replaced item back; each is one atomic
 * batch whose every statement checks the same condition (the import is still open; the confirm is still in force), so
 * a second press, a retry or another tab writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { and, eq, isNull, or, sql } from "drizzle-orm"

import { Drizzle } from "@beep/d1/Drizzle"
import * as Span from "@beep/observability/Span"

import { activity } from "@inventory/access-host/Activity.table"
import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import type { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { withActingOperator } from "@inventory/kernel/Activity"
import { DownloadFact } from "@inventory/kernel/ActivityCatalog"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { importDraft } from "./ImportDraft.table.ts"
import { ActivityLine } from "./internal/auditLine.ts"
import { columnsOf } from "./internal/importColumns.ts"
import { confirmOf } from "./internal/importConfirm.ts"
import { failedOf } from "./internal/importFailed.ts"
import { formerOf } from "./internal/importFormer.ts"
import { Scope, importStoreKit } from "./internal/importKit.ts"
import { listsOf } from "./internal/importLists.ts"
import { readsOf } from "./internal/importReads.ts"
import { removingOf } from "./internal/importRemoving.ts"
import { stagedOf } from "./internal/importStaged.ts"
import { takeBackOf } from "./internal/importTakeBack.ts"
import { uploadsOf } from "./internal/importUploads.ts"
import { itemOfRow } from "./internal/itemRowReads.ts"
import { storageRefused } from "./internal/storage.ts"

/**
 * `ImportStore` on D1: its operations assembled from the per-concern statement groups plus the download activity line, each write one atomic batch.
 *
 * @category layers
 */
export const ImportStoreD1 = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const kit = yield* importStoreKit
    const reads = readsOf(kit)
    const { findDraft, findItems, findUploadRow } = reads
    const former = formerOf(kit)
    const uploads = yield* uploadsOf({ ...kit, ...reads })
    const staged = stagedOf({ ...kit, ...reads })
    const lists = yield* listsOf({ ...kit, ...reads })
    const removing = yield* removingOf(kit)
    const columns = columnsOf({ ...kit, ...reads })
    const confirming = yield* confirmOf({ ...kit, ...lists })
    const takeBacks = yield* takeBackOf({ ...kit, ...former })
    const failings = yield* failedOf(kit)

    const startedUpload: ImportStoreShape["startedUpload"] = uploads.startedUpload
    const beginUpload: ImportStoreShape["beginUpload"] = uploads.beginUpload
    const findUpload: ImportStoreShape["findUpload"] = dual(
      2,
      Effect.fn("Imports.findUpload")(function* (
        self: string,
        actor: Member
      ): Effect.fn.Return<O.Option<Upload>, StorageUnavailable> {
        return yield* findUploadRow({ org: actor.organizationId, actor: actor.id, id: self }).pipe(
          storageRefused({ step: "Imports.findUpload", during: "Read" })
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
        return yield* former
          .findFixed(Scope.make({ org: organizationId, id: self }))
          .pipe(storageRefused({ step: "Imports.fixed", during: "Read" }))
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
    const finishReopen: ImportStoreShape["finishReopen"] = lists.finishReopen
    const listOpen: ImportStoreShape["listOpen"] = lists.listOpen
    const listPast: ImportStoreShape["listPast"] = lists.listPast
    const removePastTheModel: ImportStoreShape["removePastTheModel"] = removing.removePastTheModel
    const choices: ImportStoreShape["choices"] = columns.choices
    const createdRows: ImportStoreShape["createdRows"] = columns.createdRows
    const find: ImportStoreShape["find"] = dual(
      2,
      Effect.fn("Imports.find")(function* (
        self: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<O.Option<Draft>, StorageUnavailable> {
        return yield* findDraft(Scope.make({ org: organizationId, id: self })).pipe(
          storageRefused({ step: "Imports.find", during: "Read" })
        )
      })
    )
    const outcomes: ImportStoreShape["outcomes"] = dual(
      2,
      Effect.fn("Imports.outcomes")(function* (
        self: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<RowOutcome>, StorageUnavailable> {
        return yield* former
          .findOutcomes(Scope.make({ org: organizationId, id: self }))
          .pipe(storageRefused({ step: "Imports.outcomes", during: "Read" }))
      })
    )
    const items: ImportStoreShape["items"] = Effect.fn("Imports.items")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<StoredItem>, StorageUnavailable> {
      return yield* findItems(organizationId).pipe(
        Effect.map(A.map(itemOfRow)),
        storageRefused({ step: "Imports.items", during: "Read" })
      )
    })

    const downloadLine = yield* Drizzle.statement({
      Request: S.Struct({ audit: ActivityLine, fact: S.fromJsonString(DownloadFact) }),
      Result: kit.Ids,
      build: ({ request: { audit, fact }, db }) => {
        const tag = sql`json_extract(${fact}, '$._tag')`
        const change = sql`json_extract(${fact}, '$.change')`
        const revision = sql`json_extract(${fact}, '$.revision')`
        return db
          .insert(activity)
          .select(
            db
              .select({
                id: sql`${audit.id}`.as("id"),
                organizationId: sql`${audit.org}`.as("organizationId"),
                actorId: sql`${audit.actor}`.as("actorId"),
                actorName: sql`${audit.name}`.as("actorName"),
                operator: sql`${audit.operator}`.as("operator"),
                action: tag.as("action"),
                detail: sql`''`.as("detail"),
                createdAt: sql`${audit.at}`.as("createdAt"),
                fact: sql`${fact}`.as("fact")
              })
              .from(importDraft)
              .where(
                and(
                  eq(importDraft.organizationId, audit.org),
                  eq(importDraft.id, sql`json_extract(${fact}, '$.importId')`),
                  // Each number the fact names must be the draft's; a fact that names neither proves nothing.
                  sql`coalesce(${change}, ${revision}) IS NOT NULL`,
                  or(isNull(change), eq(importDraft.draftChange, change)),
                  or(isNull(revision), eq(importDraft.revision, revision)),
                  or(
                    and(sql`${tag} = 'ReviewDownload'`, eq(importDraft.draftStanding, sql`'Open'`)),
                    and(sql`${tag} = 'Downloaded'`, sql`${importDraft.draftStanding} IN ('Imported', 'TakenBack')`)
                  )
                )
              )
          )
          .onConflictDoUpdate({
            target: [activity.organizationId, activity.id],
            set: { fact: sql`excluded.fact` },
            setWhere: sql`${activity.fact} = excluded.fact AND ${activity.actorId} = excluded.actorId`
          })
          .returning({ id: activity.id })
      }
    })
    const recordDownload: ImportStoreShape["recordDownload"] = Effect.fn("Imports.recordDownload")(
      (write: Parameters<ImportStoreShape["recordDownload"]>[0]) =>
        withActingOperator(write.audit).pipe(
          Effect.flatMap((audit) => kit.run(downloadLine({ ...write, audit }))),
          Effect.map(A.isReadonlyArrayNonEmpty),
          storageRefused({ step: "Imports.recordDownload", during: "Write" }),
          Span.before({
            "import.id": write.fact.importId,
            "import.rows": write.fact.rows,
            ...R.getSomes({ "import.revision": write.fact.revision })
          }),
          Span.outcome((recorded) => !recorded)
        )
    )
    return ImportStore.of({
      startedUpload,
      beginUpload,
      findUpload,
      putChunk,
      uploadChunks,
      finishUpload,
      discardUpload,
      recordDownload,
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
      finishReopen,
      listOpen,
      listPast,
      removePastTheModel,
      choices,
      createdRows,
      find,
      outcomes,
      items
    })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provide(Drizzle.layer))
