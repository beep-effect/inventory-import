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
import type * as Statement from "effect/sql/Statement"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import * as Meter from "@beep/observability/Meter"
import * as Span from "@beep/observability/Span"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { abandonedAfterMinutes, maxChunkChars } from "@inventory/catalog-domain/Staging/Upload.rules"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportStoreKit } from "../ImportStore.adapter.ts"
import { uploadPieceChars, uploadPieceDuration } from "../Upload.metrics.ts"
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
    identifier: "WithinValueBytes",
    description: "No more bytes than D1 holds in one value"
  })
).annotate({ identifier: "OneValue", description: "A JSON text that fits one D1 value" })

/** The guards a batch's writes share, and the upload's members. */
export const uploadsOf = (deps: ImportStoreKit & Pick<ImportReads, "findUploadChunks">) => {
  const { sql, batch, run, random, now, RowsJson, Ids, Scope, UploadScope, findUploadChunks } = deps

  const fitsOneValue = S.is(OneValue)

  // -- Guards every write of a batch shares ----------------------------------------------------------------

  const stillOpen: {
    (id: string): (org: string) => Statement.Fragment
    (org: string, id: string): Statement.Fragment
  } = dual(
    2,
    (org: string, id: string): Statement.Fragment => sql`EXISTS (SELECT 1 FROM importDraft
      WHERE organizationId = ${org} AND id = ${id} AND status = 'open')`
  )
  const stillUploading: {
    (actor: string, id: string): (org: string) => Statement.Fragment
    (org: string, actor: string, id: string): Statement.Fragment
  } = dual(
    3,
    (org: string, actor: string, id: string): Statement.Fragment => sql`EXISTS (SELECT 1 FROM importUpload
      WHERE organizationId = ${org} AND id = ${id} AND actorId = ${actor})`
  )

  // -- Uploads ---------------------------------------------------------------------------------------------

  const dropAbandonedChunks = D1.statement({
    Request: AbandonedBefore,
    Result: NoRows,
    execute: (r) => sql`DELETE FROM importUploadChunk WHERE organizationId = ${r.org}
        AND uploadId IN (SELECT id FROM importUpload WHERE organizationId = ${r.org} AND createdAt < ${r.before})`
  })
  const dropAbandonedUploads = D1.statement({
    Request: AbandonedBefore,
    Result: NoRows,
    execute: (r) => sql`DELETE FROM importUpload WHERE organizationId = ${r.org} AND createdAt < ${r.before}`
  })
  const insertUpload = D1.statement({
    Request: S.Struct({ ...UploadInsert.fields, headJson: OneValue }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO importUpload (id, organizationId, actorId, actorName, requestKey, fileName,
          headJson, rowCount, chunkCount, createdAt)
        VALUES (${r.id}, ${r.org}, ${r.actor}, ${r.name}, ${r.key}, ${r.fileName}, ${r.headJson}, ${r.rowCount},
          ${r.chunkCount}, ${r.at})
        ON CONFLICT (organizationId, actorId, requestKey) DO NOTHING`
  })
  // In the begin's own batch: the upload its key names once the insert has run, the one just written or the one an
  // earlier begin with the same key wrote. Read anywhere later, a finish or a discard could have taken it first.
  const startedUpload = D1.statement({
    Request: S.Struct({ org: S.String, actor: S.String, key: S.String }),
    Result: Ids,
    execute: (r) => sql`SELECT id FROM importUpload
        WHERE organizationId = ${r.org} AND actorId = ${r.actor} AND requestKey = ${r.key}`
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
        storageRefused({ step: "Imports.putChunk", during: "write" }),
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
      const before = DateTime.subtract(at, { minutes: abandonedAfterMinutes })
      const headJson = yield* S.encodeEffect(StagedHeadJson)(head).pipe(
        ownValue("Imports.beginUpload: the file's headings did not encode for storage")
      )
      // D1 refuses a value over 2 MB. Say so in words before it does.
      if (!fitsOneValue(headJson)) {
        return Result.fail(fileProblem.tooLong({ fileName: head.fileName, part: "headings" }))
      }
      const org = actor.organizationId
      const [, , , started] = yield* batch([
        dropAbandonedChunks(AbandonedBefore.make({ org, before }, { disableChecks: true })),
        dropAbandonedUploads(AbandonedBefore.make({ org, before }, { disableChecks: true })),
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
      ]).pipe(storageRefused({ step: "Imports.beginUpload", during: "write" }))
      // The batch is one transaction, and its insert leaves a row for the key whichever begin wrote it.
      return yield* O.match(A.head(started), {
        onNone: () =>
          Effect.die(Invariant.make({ message: "Imports.beginUpload: the begin's batch read no upload for its key" })),
        onSome: (row) => Effect.succeed(Result.succeed(ImportId.make(row.id)))
      })
    }, beginSpan)
  )

  const insertChunk = D1.statement({
    Request: S.Struct({
      ...UploadScope.fields,
      seq: S.Int,
      rowCount: S.Int,
      rows: OneValue
    }),
    Result: NoRows,
    // The first copy of a piece stays: a retry carries the same rows, and a different second copy would be a
    // client mistake that must not replace rows already counted.
    execute: (r) => sql`INSERT INTO importUploadChunk (uploadId, organizationId, seq, rowCount, rowsJson)
        SELECT ${r.id}, ${r.org}, ${r.seq}, ${r.rowCount}, ${r.rows}
        WHERE ${stillUploading(r.org, r.actor, r.id)}
        ON CONFLICT (organizationId, uploadId, seq) DO NOTHING`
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
        return Result.fail(fileProblem.tooLong({ fileName: upload.fileName, part: "cells" }))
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
        S.SchemaError | SqlError.SqlError
      > {
        return yield* findUploadChunks(
          Scope.make({ org: actor.organizationId, id: upload.id }, { disableChecks: true })
        )
      },
      storageRefused({ step: "Imports.uploadChunks", during: "read" })
    )
  )

  const draftFromUpload = D1.statement({
    Request: S.Struct({ ...UploadScope.fields, at: D1Instant, needsAtStart: S.Int }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO importDraft (id, organizationId, actorId, actorName, fileName, headJson,
          rowCount, status, createdAt, needsAtStart)
        SELECT id, organizationId, actorId, actorName, fileName, headJson, rowCount, 'open', ${r.at}, ${r.needsAtStart}
        FROM importUpload WHERE organizationId = ${r.org} AND id = ${r.id} AND actorId = ${r.actor}`
  })
  const chunksFromUpload = D1.statement({
    Request: UploadScope,
    Result: NoRows,
    execute: (r) => sql`INSERT INTO importChunk (importId, organizationId, seq, rowsJson)
        SELECT uploadId, organizationId, seq, rowsJson FROM importUploadChunk
        WHERE organizationId = ${r.org} AND uploadId = ${r.id} AND ${stillUploading(r.org, r.actor, r.id)}`
  })
  const uploadedLine = D1.statement({
    Request: S.Struct({
      ...Acting.fields,
      upload: S.String,
      activity: S.String,
      detail: S.String,
      at: D1Instant
    }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Uploaded a file', ${r.detail}, ${r.at}
        WHERE ${stillUploading(r.org, r.actor, r.upload)}`
  })
  const dropUploadChunks = D1.statement({
    Request: UploadScope,
    Result: NoRows,
    execute: (r) => sql`DELETE FROM importUploadChunk WHERE organizationId = ${r.org} AND uploadId = ${r.id}
        AND ${stillUploading(r.org, r.actor, r.id)}`
  })
  const dropUpload = D1.statement({
    Request: UploadScope,
    Result: Ids,
    execute: (r) => sql`DELETE FROM importUpload
        WHERE organizationId = ${r.org} AND id = ${r.id} AND actorId = ${r.actor} RETURNING id`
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
      const scope = UploadScope.make(
        { org: actor.organizationId, actor: actor.id, id: upload.id },
        { disableChecks: true }
      )
      const [, , , , dropped] = yield* batch([
        draftFromUpload({ ...scope, at, needsAtStart }),
        chunksFromUpload(scope),
        uploadedLine({
          ...Acting.ofMember(actor),
          upload: upload.id,
          activity,
          detail: `${upload.fileName}: ${upload.rowCount} rows staged, nothing imported yet`,
          at
        }),
        dropUploadChunks(scope),
        dropUpload(scope)
      ]).pipe(storageRefused({ step: "Imports.finishUpload", during: "write" }))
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
      const scope = UploadScope.make({ org: actor.organizationId, actor: actor.id, id }, { disableChecks: true })
      const [, dropped] = yield* batch([dropUploadChunks(scope), dropUpload(scope)]).pipe(
        storageRefused({ step: "Imports.discardUpload", during: "write" })
      )
      return A.isReadonlyArrayNonEmpty(dropped)
    })
  )

  return { stillOpen, beginUpload, putChunk, uploadChunks, finishUpload, discardUpload }
}
