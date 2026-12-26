/**
 * Storage for imports: the staged file, and what is read of an import's confirms, items and changed values, all from the
 * rows the model's projections store. SQL lives here only; every statement filters on the organization, and goes
 * through a Schema both ways (`SqlSchema` over `Drizzle.query` for a read, `Drizzle.statement` from the D1 package for
 * a write). The rule not to break: the app confirms and takes back through the catalog's model, never here.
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
import { failedOf } from "./internal/importFailed.ts"
import { Scope, importStoreKit } from "./internal/importKit.ts"
import { listsOf } from "./internal/importLists.ts"
import { readsOf } from "./internal/importReads.ts"
import { stagedOf } from "./internal/importStaged.ts"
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
    const uploads = yield* uploadsOf({ ...kit, ...reads })
    const staged = stagedOf({ ...kit, ...reads })
    const lists = listsOf({ ...kit, ...reads })
    const columns = columnsOf({ ...kit, ...reads })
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
    const failed: ImportStoreShape["failed"] = failings.failed
    const decisions: ImportStoreShape["decisions"] = staged.decisions
    const listOpen: ImportStoreShape["listOpen"] = lists.listOpen
    const listPast: ImportStoreShape["listPast"] = lists.listPast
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
      failed,
      decisions,
      listOpen,
      listPast,
      choices,
      createdRows,
      find,
      items
    })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provide(Drizzle.layer))
