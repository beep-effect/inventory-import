/**
 * An upload from its begin to the import it becomes, and the guards every write of a batch shares: a part of
 * `ImportStore.adapter.ts`. The one thing not to break: finishing an upload is one batch.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"

import type { SQL } from "drizzle-orm"
import { and, eq, exists, inArray, lt, sql } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"
import * as Meter from "@beep/observability/Meter"
import * as Span from "@beep/observability/Span"

import { activity } from "@inventory/access-host/Activity.table"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { abandonedAfter, maxChunkChars } from "@inventory/catalog-domain/Staging/Upload.rules"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { importChunk } from "../ImportChunk.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importUpload } from "../ImportUpload.table.ts"
import { importUploadChunk } from "../ImportUploadChunk.table.ts"
import { uploadPieceChars, uploadPieceDuration } from "../Upload.metrics.ts"
import { actingOperatorName } from "./auditLine.ts"
import { $I } from "./identity.ts"
import type { ImportStoreKit } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import { AbandonedBefore, Acting, UploadInsert } from "./importRows.ts"
import { ownValue } from "./ownValue.ts"
import { utf8Bytes, valueBytes } from "./pieces.ts"
import type { StorageFailure } from "./storage.ts"
import { storageRefused } from "./storage.ts"

/**
 * A JSON text that fits one column: within the characters the browser cuts its pieces to (`maxChunkChars`), and within
 * the bytes D1 holds in a value (`valueBytes`). A piece of "€" stays under the first and passes the second: each is
 * three bytes. Anything longer is the person's `tooLong` sentence, said before the write; the insert binds through it
 * too, so a statement never sends D1 a value it would refuse.
 */
const OneValue = S.String.check(
  S.isMaxLength(maxChunkChars),
  S.makeFilter((json: string) => utf8Bytes(json) <= valueBytes, {
    description: "No more bytes than D1 holds in one value"
  })
).pipe($I.annotate("OneValue", { description: "A JSON text that fits one D1 value" }))

// The upload is still there and still its member's: the guard each write of a finish shares, so a finish or a discard
// that landed first leaves nothing for the next to write.
const stillUploading = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly actor: string
  readonly id: string
}): SQL =>
  exists(
    input.db
      .select({ one: sql`1` })
      .from(importUpload)
      .where(
        and(
          eq(importUpload.organizationId, input.org),
          eq(importUpload.id, input.id),
          eq(importUpload.actorId, input.actor)
        )
      )
  )

/**
 * The upload's members, its statements resolved once.
 *
 * @category programs
 */
export const uploadsOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit & Pick<ImportReads, "findUploadChunks">
): Effect.fn.Return<
  Pick<ImportStoreShape, "beginUpload" | "putChunk" | "uploadChunks" | "finishUpload" | "discardUpload">,
  never,
  Drizzle
> {
  const { batch, run, random, now, RowsJson, Ids, Scope, UploadScope, findUploadChunks } = deps

  const fitsOneValue = S.is(OneValue)

  // -- Uploads ---------------------------------------------------------------------------------------------

  const dropAbandonedChunks = yield* Drizzle.statement({
    Request: AbandonedBefore,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.delete(importUploadChunk).where(
        and(
          eq(importUploadChunk.organizationId, r.org),
          inArray(
            importUploadChunk.uploadId,
            db
              .select({ id: importUpload.id })
              .from(importUpload)
              .where(and(eq(importUpload.organizationId, r.org), lt(importUpload.createdAt, r.before)))
          )
        )
      )
  })
  const dropAbandonedUploads = yield* Drizzle.statement({
    Request: AbandonedBefore,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.delete(importUpload).where(and(eq(importUpload.organizationId, r.org), lt(importUpload.createdAt, r.before)))
  })
  const insertUpload = yield* Drizzle.statement({
    Request: S.Struct({ ...UploadInsert.fields, headJson: OneValue }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .insert(importUpload)
        .values({
          id: r.id,
          organizationId: r.org,
          actorId: r.actor,
          actorName: r.name,
          requestKey: r.key,
          fileName: r.fileName,
          headJson: r.headJson,
          rowCount: r.rowCount,
          chunkCount: r.chunkCount,
          createdAt: r.at
        })
        .onConflictDoNothing({ target: [importUpload.organizationId, importUpload.actorId, importUpload.requestKey] })
  })
  // In the begin's own batch: the upload its key names once the insert has run, the one just written or the one an
  // earlier begin with the same key wrote. Read anywhere later, a finish or a discard could have taken it first.
  const startedUpload = yield* Drizzle.statement({
    Request: S.Struct({ org: S.String, actor: S.String, key: S.String }),
    Result: Ids,
    build: ({ request: r, db }) =>
      db
        .select({ id: importUpload.id })
        .from(importUpload)
        .where(
          and(
            eq(importUpload.organizationId, r.org),
            eq(importUpload.actorId, r.actor),
            eq(importUpload.requestKey, r.key)
          )
        )
  })

  // What the span says: the sizes the browser announced, the upload's id once there is one, and `refused` for a file
  // whose headings are too long to store. Never the file's name.
  const beginSpan: {
    (
      _head: StagedHead,
      _actor: Member,
      _key: string,
      counts: { readonly rowCount: number; readonly chunkCount: number }
    ): <E, R>(
      effect: Effect.Effect<Result.Result<ImportId, FileProblem>, E, R>
    ) => Effect.Effect<Result.Result<ImportId, FileProblem>, E, R>
    <E, R>(
      effect: Effect.Effect<Result.Result<ImportId, FileProblem>, E, R>,
      _head: StagedHead,
      _actor: Member,
      _key: string,
      counts: { readonly rowCount: number; readonly chunkCount: number }
    ): Effect.Effect<Result.Result<ImportId, FileProblem>, E, R>
  } = dual(
    5,
    <E, R>(
      effect: Effect.Effect<Result.Result<ImportId, FileProblem>, E, R>,
      _head: StagedHead,
      _actor: Member,
      _key: string,
      counts: { readonly rowCount: number; readonly chunkCount: number }
    ): Effect.Effect<Result.Result<ImportId, FileProblem>, E, R> =>
      effect.pipe(
        Span.before({ "upload.rows": counts.rowCount, "upload.chunks": counts.chunkCount }),
        Span.after(Result.match({ onFailure: () => ({}), onSuccess: (id) => ({ "import.id": id }) })),
        Span.outcome(Result.isFailure)
      )
  )
  // One piece: which upload, which piece and how many rows; the body adds its size. `refused` for cells too long.
  const chunkSpan: {
    (
      upload: Upload,
      _actor: Member,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): <R>(
      effect: Effect.Effect<Result.Result<void, FileProblem>, StorageFailure, R>
    ) => Effect.Effect<Result.Result<void, FileProblem>, StorageUnavailable, R>
    <R>(
      effect: Effect.Effect<Result.Result<void, FileProblem>, StorageFailure, R>,
      upload: Upload,
      _actor: Member,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): Effect.Effect<Result.Result<void, FileProblem>, StorageUnavailable, R>
  } = dual(
    5,
    <R>(
      effect: Effect.Effect<Result.Result<void, FileProblem>, StorageFailure, R>,
      upload: Upload,
      _actor: Member,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): Effect.Effect<Result.Result<void, FileProblem>, StorageUnavailable, R> =>
      effect.pipe(
        storageRefused({ step: "Imports.putChunk", during: "Write" }),
        Span.before({ "import.id": upload.id, "upload.seq": seq, "upload.rows": rows.length }),
        Span.outcome(Result.isFailure)
      )
  )
  // The upload becoming an import: `finished`, or `gone` when another request finished or dropped it first.
  const finishSpan: {
    (
      upload: Upload
    ): <E, R>(
      effect: Effect.Effect<boolean, E | StorageUnavailable, R>
    ) => Effect.Effect<boolean, E | StorageUnavailable, R>
    <E, R>(
      effect: Effect.Effect<boolean, E | StorageUnavailable, R>,
      upload: Upload
    ): Effect.Effect<boolean, E | StorageUnavailable, R>
  } = dual(
    2,
    <E, R>(
      effect: Effect.Effect<boolean, E | StorageUnavailable, R>,
      upload: Upload
    ): Effect.Effect<boolean, E | StorageUnavailable, R> =>
      effect.pipe(
        Span.before({ "import.id": upload.id }),
        Span.after((finished) => ({ "import.result": finished ? "finished" : "gone" })),
        Span.outcome((finished) => !finished)
      )
  )

  const beginUpload: ImportStoreShape["beginUpload"] = dual(
    4,
    Effect.fn("Imports.beginUpload")(function* (
      head: StagedHead,
      actor: Member,
      key: UploadKey,
      counts: { readonly rowCount: number; readonly chunkCount: number }
    ): Effect.fn.Return<Result.Result<ImportId, FileProblem>, StorageUnavailable> {
      const made = yield* random.uuidV4()
      const id = ImportId.make(made)
      const at = yield* now
      const before = DateTime.subtractDuration(at, abandonedAfter)
      const headJson = yield* S.encodeEffect(StagedHeadJson)(head).pipe(
        ownValue("Imports.beginUpload: the file's headings did not encode for storage")
      )
      // D1 refuses a value over 2 MB. Say so in words before it does.
      if (!fitsOneValue(headJson)) {
        return Result.fail(fileProblem.tooLong({ fileName: head.fileName, part: "Headings" }))
      }
      const org = actor.organizationId
      const [, , , started] = yield* batch([
        dropAbandonedChunks(AbandonedBefore.make({ org, before })),
        dropAbandonedUploads(AbandonedBefore.make({ org, before })),
        insertUpload({
          ...Acting.ofMember(actor),
          id,
          key,
          fileName: head.fileName,
          headJson,
          ...counts,
          at
        }),
        startedUpload({ org, actor: actor.id, key })
      ]).pipe(storageRefused({ step: "Imports.beginUpload", during: "Write" }))
      // The batch is one transaction, and its insert leaves a row for the key whichever begin wrote it.
      return yield* O.match(A.head(started), {
        onNone: () =>
          Effect.die(Invariant.make({ message: "Imports.beginUpload: the begin's batch read no upload for its key" })),
        onSome: (row) => Effect.succeed(Result.succeed(ImportId.make(row.id)))
      })
    }, beginSpan)
  )

  const insertChunk = yield* Drizzle.statement({
    Request: S.Struct({
      ...UploadScope.fields,
      seq: S.Int,
      rowCount: S.Int,
      rows: OneValue
    }),
    Result: NoRows,
    // The first copy of a piece stays: a retry carries the same rows, and a different second copy would be a
    // client mistake that must not replace rows already counted.
    build: ({ request: r, db }) =>
      db
        .insert(importUploadChunk)
        .select(
          db
            .select({
              uploadId: sql`${r.id}`.as("uploadId"),
              organizationId: sql`${r.org}`.as("organizationId"),
              seq: sql`${r.seq}`.as("seq"),
              rowCount: sql`${r.rowCount}`.as("rowCount"),
              rowsJson: sql`${r.rows}`.as("rowsJson")
            })
            .from(sql`(SELECT 1)`)
            .where(stillUploading({ db, org: r.org, actor: r.actor, id: r.id }))
        )
        .onConflictDoNothing({
          target: [importUploadChunk.organizationId, importUploadChunk.uploadId, importUploadChunk.seq]
        })
  })

  const putChunk: ImportStoreShape["putChunk"] = dual(
    4,
    Effect.fn("Imports.putChunk")(function* (
      upload: Upload,
      actor: Member,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): Effect.fn.Return<Result.Result<void, FileProblem>, S.SchemaError | D1Error> {
      const json = yield* S.encodeEffect(RowsJson)(rows)
      yield* Span.note({ "upload.chars": json.length })
      yield* Meter.put(uploadPieceChars, {}, json.length)
      if (!fitsOneValue(json)) {
        return Result.fail(fileProblem.tooLong({ fileName: upload.fileName, part: "Cells" }))
      }
      const [elapsed] = yield* run(
        insertChunk({
          org: actor.organizationId,
          actor: actor.id,
          id: upload.id,
          seq,
          rowCount: rows.length,
          rows: json
        })
      ).pipe(Effect.timed)
      yield* Meter.put(uploadPieceDuration, {}, Duration.toMillis(elapsed))
      return Result.succeed(undefined)
    }, chunkSpan)
  )

  const uploadChunks: ImportStoreShape["uploadChunks"] = dual(
    2,
    Effect.fn("Imports.uploadChunks")(
      function* (
        upload: Upload,
        actor: Member
      ): Effect.fn.Return<
        ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow> }>,
        S.SchemaError | SqlError.SqlError | D1Error
      > {
        return yield* findUploadChunks(Scope.make({ org: actor.organizationId, id: upload.id }))
      },
      storageRefused({ step: "Imports.uploadChunks", during: "Read" })
    )
  )

  const draftFromUpload = yield* Drizzle.statement({
    Request: S.Struct({ ...UploadScope.fields, at: D1Instant, needsAtStart: S.Int }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.insert(importDraft).select(
        db
          .select({
            id: importUpload.id,
            organizationId: importUpload.organizationId,
            actorId: importUpload.actorId,
            actorName: importUpload.actorName,
            fileName: importUpload.fileName,
            headJson: importUpload.headJson,
            rowCount: importUpload.rowCount,
            status: sql`'Open'`.as("status"),
            createdAt: sql`${r.at}`.as("createdAt"),
            needsAtStart: sql`${r.needsAtStart}`.as("needsAtStart")
          })
          .from(importUpload)
          .where(
            and(eq(importUpload.organizationId, r.org), eq(importUpload.id, r.id), eq(importUpload.actorId, r.actor))
          )
      )
  })
  const chunksFromUpload = yield* Drizzle.statement({
    Request: UploadScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.insert(importChunk).select(
        db
          .select({
            importId: importUploadChunk.uploadId,
            organizationId: importUploadChunk.organizationId,
            seq: importUploadChunk.seq,
            rowsJson: importUploadChunk.rowsJson
          })
          .from(importUploadChunk)
          .where(
            and(
              eq(importUploadChunk.organizationId, r.org),
              eq(importUploadChunk.uploadId, r.id),
              stillUploading({ db, org: r.org, actor: r.actor, id: r.id })
            )
          )
      )
  })
  const uploadedLine = yield* Drizzle.statement({
    Request: S.Struct({
      ...Acting.fields,
      upload: S.String,
      activity: S.String,
      fact: S.fromJsonString(ActivityFact),
      at: D1Instant,
      operator: S.NullOr(S.String)
    }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.insert(activity).select(
        db
          .select({
            id: sql`${r.activity}`.as("id"),
            organizationId: sql`${r.org}`.as("organizationId"),
            actorId: sql`${r.actor}`.as("actorId"),
            actorName: sql`${r.name}`.as("actorName"),
            operator: sql`${r.operator}`.as("operator"),
            action: sql`'Uploaded'`.as("action"),
            detail: sql`''`.as("detail"),
            createdAt: sql`${r.at}`.as("createdAt"),
            fact: sql`${r.fact}`.as("fact")
          })
          .from(sql`(SELECT 1)`)
          .where(stillUploading({ db, org: r.org, actor: r.actor, id: r.upload }))
      )
  })
  const dropUploadChunks = yield* Drizzle.statement({
    Request: UploadScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .delete(importUploadChunk)
        .where(
          and(
            eq(importUploadChunk.organizationId, r.org),
            eq(importUploadChunk.uploadId, r.id),
            stillUploading({ db, org: r.org, actor: r.actor, id: r.id })
          )
        )
  })
  const dropUpload = yield* Drizzle.statement({
    Request: UploadScope,
    Result: Ids,
    build: ({ request: r, db }) =>
      db
        .delete(importUpload)
        .where(
          and(eq(importUpload.organizationId, r.org), eq(importUpload.id, r.id), eq(importUpload.actorId, r.actor))
        )
        .returning({ id: importUpload.id })
  })

  const finishUpload: ImportStoreShape["finishUpload"] = dual(
    3,
    Effect.fn("Imports.finishUpload")(function* (
      upload: Upload,
      actor: Member,
      needsAtStart: number
    ): Effect.fn.Return<boolean, StorageUnavailable> {
      const activity = yield* random.uuidV4()
      const at = yield* now
      const operator = yield* actingOperatorName
      const scope = UploadScope.make({ org: actor.organizationId, actor: actor.id, id: upload.id })
      const [, , , , dropped] = yield* batch([
        draftFromUpload({ ...scope, at, needsAtStart }),
        chunksFromUpload(scope),
        uploadedLine({
          ...Acting.ofMember(actor),
          upload: upload.id,
          activity,
          fact: ActivityFact.cases.Uploaded.make({ fileName: upload.fileName, rows: upload.rowCount }),
          at,
          operator
        }),
        dropUploadChunks(scope),
        dropUpload(scope)
      ]).pipe(storageRefused({ step: "Imports.finishUpload", during: "Write" }))
      // The last statement returns the upload's id only when this batch was the one that finished it.
      return A.isReadonlyArrayNonEmpty(dropped)
    }, finishSpan)
  )

  const discardUpload: ImportStoreShape["discardUpload"] = dual(
    2,
    Effect.fn("Imports.discardUpload")(function* (
      id: string,
      actor: Member
    ): Effect.fn.Return<boolean, StorageUnavailable> {
      const scope = UploadScope.make({ org: actor.organizationId, actor: actor.id, id })
      const [, dropped] = yield* batch([dropUploadChunks(scope), dropUpload(scope)]).pipe(
        storageRefused({ step: "Imports.discardUpload", during: "Write" })
      )
      return A.isReadonlyArrayNonEmpty(dropped)
    })
  )

  return { beginUpload, putChunk, uploadChunks, finishUpload, discardUpload }
})
