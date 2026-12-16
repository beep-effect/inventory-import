/**
 * The import store in memory, its uploads: a file sent up in pieces, until it is finished or discarded.
 * Its package's own: `ImportStoreMemory` in `Catalog.memory.ts` is built from it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ownValue } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"

import type { CatalogState } from "../Catalog.memory.ts"
import { MemDraft, MemUpload } from "../CatalogRows.memory.ts"
import type { ImportStoreShape } from "../Import/ImportStore.port.ts"
import { Draft } from "../Import/values/Draft.value.ts"
import { Upload } from "../Import/values/Upload.value.ts"
import { uploadedLine } from "../Staging/UploadActivity.rules.ts"
import type { TwinParts } from "./memoryState.ts"
import { line } from "./memoryState.ts"

/**
 * Build the in-memory operations for receiving and staging file pieces.
 *
 * @category constructors
 */
export const memoryUploads = ({
  ref,
  random
}: TwinParts): Pick<
  ImportStoreShape,
  "startedUpload" | "beginUpload" | "findUpload" | "putChunk" | "uploadChunks" | "finishUpload" | "discardUpload"
> => {
  const uploadOf: {
    (actor: Member, id: string): (state: CatalogState) => O.Option<MemUpload>
    (state: CatalogState, actor: Member, id: string): O.Option<MemUpload>
  } = dual(3, (state: CatalogState, actor: Member, id: string): O.Option<MemUpload> =>
    A.findFirst(
      state.uploads,
      (upload) => upload.organizationId === actor.organizationId && upload.actorId === actor.id && upload.id === id
    )
  )

  const asUpload = (upload: MemUpload): Upload =>
    Upload.make({
      id: upload.id,
      fileName: upload.head.fileName,
      headJson: upload.headJson,
      rowCount: upload.rowCount,
      chunkCount: upload.chunkCount
    })

  const startedBy: {
    (actor: Member, key: UploadKey): (state: CatalogState) => O.Option<MemUpload>
    (state: CatalogState, actor: Member, key: UploadKey): O.Option<MemUpload>
  } = dual(3, (state: CatalogState, actor: Member, key: UploadKey): O.Option<MemUpload> =>
    A.findFirst(
      state.uploads,
      (upload) => upload.organizationId === actor.organizationId && upload.actorId === actor.id && upload.key === key
    )
  )

  const startedUpload: ImportStoreShape["startedUpload"] = Effect.fn("ImportStore.startedUpload")(function* (asked: {
    readonly key: UploadKey
    readonly actor: Member
  }): Effect.fn.Return<O.Option<ImportId>> {
    const state = yield* Ref.get(ref)
    return O.map(startedBy(state, asked.actor, asked.key), (upload) => upload.id)
  })

  const beginUploadBy: {
    (
      key: UploadKey,
      head: StagedHead,
      counts: { readonly rowCount: number; readonly chunkCount: number; readonly id?: ImportId }
    ): (actor: Member) => Effect.Effect<Result.Result<ImportId, FileProblem>>
    (
      actor: Member,
      key: UploadKey,
      head: StagedHead,
      counts: { readonly rowCount: number; readonly chunkCount: number; readonly id?: ImportId }
    ): Effect.Effect<Result.Result<ImportId, FileProblem>>
  } = dual(
    4,
    Effect.fnUntraced(function* (
      actor: Member,
      key: UploadKey,
      head: StagedHead,
      counts: { readonly rowCount: number; readonly chunkCount: number; readonly id?: ImportId }
    ): Effect.fn.Return<Result.Result<ImportId, FileProblem>, S.SchemaError> {
      // The id the caller recorded the upload's beginning under, or a fresh one where no record is kept.
      const made = yield* O.match(O.fromUndefinedOr(counts.id), {
        onNone: () => Effect.map(random.uuidV4(), (fresh) => ImportId.make(fresh)),
        onSome: (given) => Effect.succeed(given)
      })
      const now = yield* DateTime.now
      const headJson = yield* StagedHeadJson.encodeEffect(head)
      const id = yield* Ref.modify(ref, (state): readonly [ImportId, CatalogState] => {
        const same = startedBy(state, actor, key)
        if (O.isSome(same)) return [same.value.id, state]
        const upload = MemUpload.make({
          organizationId: actor.organizationId,
          actorId: actor.id,
          actorName: actor.name,
          key,
          id: made,
          head,
          headJson,
          rowCount: counts.rowCount,
          chunkCount: counts.chunkCount,
          createdAt: now,
          chunks: []
        })
        return [upload.id, Struct.assign(state, { uploads: A.append(state.uploads, upload) })]
      })
      const answer: Result.Result<ImportId, FileProblem> = Result.succeed(id)
      return answer
    }, ownValue("ImportStore.beginUpload: the staged head did not encode"))
  )

  const putChunkBy: {
    (
      upload: Upload,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): (actor: Member) => Effect.Effect<Result.Result<void, FileProblem>>
    (
      actor: Member,
      upload: Upload,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): Effect.Effect<Result.Result<void, FileProblem>>
  } = dual(
    4,
    Effect.fnUntraced(function* (
      actor: Member,
      upload: Upload,
      seq: number,
      rows: ReadonlyArray<StagedRow>
    ): Effect.fn.Return<Result.Result<void, FileProblem>> {
      yield* Ref.update(ref, (state) =>
        Struct.assign(state, {
          uploads: A.map(state.uploads, (entry) =>
            entry.organizationId === actor.organizationId &&
            entry.actorId === actor.id &&
            entry.id === upload.id &&
            // The first copy of a piece stays.
            !A.some(entry.chunks, (chunk) => chunk.seq === seq)
              ? Struct.assign(entry, { chunks: A.append(entry.chunks, { seq, rows }) })
              : entry
          )
        })
      )
      const answer: Result.Result<void, FileProblem> = Result.succeed(undefined)
      return answer
    })
  )

  const finishUploadBy: {
    (upload: Upload, needsAtStart: number): (actor: Member) => Effect.Effect<boolean>
    (actor: Member, upload: Upload, needsAtStart: number): Effect.Effect<boolean>
  } = dual(
    3,
    Effect.fnUntraced(function* (actor: Member, upload: Upload, needsAtStart: number): Effect.fn.Return<boolean> {
      const id = yield* random.uuidV4()
      const at = yield* DateTime.now
      return yield* Ref.modify(ref, (state): readonly [boolean, CatalogState] => {
        const found = uploadOf(state, actor, upload.id)
        if (O.isNone(found)) return [false, state]
        const staged = found.value
        const draft = MemDraft.make({
          organizationId: actor.organizationId,
          draft: Draft.make({
            id: staged.id,
            fileName: staged.head.fileName,
            head: O.some(staged.head),
            rowCount: staged.rowCount,
            status: "Open",
            actorName: staged.actorName,
            createdAt: at,
            confirmed: O.none(),
            revision: 0,
            needsAtStart,
            choicesJson: "[]",
            moves: [],
            takenBack: [],
            takenBackFrom: 0
          }),
          rows: A.flatMap(
            A.sort(
              staged.chunks,
              Order.mapInput(Order.Number, (chunk: { readonly seq: number }) => chunk.seq)
            ),
            (chunk: { readonly rows: ReadonlyArray<StagedRow> }) => chunk.rows
          ),
          decisions: [],
          saves: 0
        })
        return [
          true,
          Struct.assign(state, {
            uploads: A.filter(state.uploads, (entry) => entry !== staged),
            drafts: A.append(state.drafts, draft),
            activity: A.append(
              state.activity,
              line({
                id,
                organizationId: actor.organizationId,
                actorId: actor.id,
                actorName: actor.name,
                ...uploadedLine(upload),
                at
              })
            )
          })
        ]
      })
    })
  )

  const beginUpload: ImportStoreShape["beginUpload"] = dual(
    4,
    (
      self: StagedHead,
      actor: Member,
      key: UploadKey,
      counts: { readonly rowCount: number; readonly chunkCount: number; readonly id?: ImportId }
    ) => beginUploadBy(actor, key, self, counts)
  )
  const findUpload: ImportStoreShape["findUpload"] = dual(2, (self: string, actor: Member) => {
    const perform: {
      (id: string): (actor: Member) => Effect.Effect<O.Option<Upload>>
      (actor: Member, id: string): Effect.Effect<O.Option<Upload>>
    } = dual(
      2,
      Effect.fnUntraced(function* (actor: Member, id: string): Effect.fn.Return<O.Option<Upload>> {
        const state = yield* Ref.get(ref)
        return O.map(uploadOf(state, actor, id), asUpload)
      })
    )
    return perform(actor, self)
  })
  const putChunk: ImportStoreShape["putChunk"] = dual(
    4,
    (self: Upload, actor: Member, seq: number, rows: ReadonlyArray<StagedRow>) => putChunkBy(actor, self, seq, rows)
  )
  const uploadChunks: ImportStoreShape["uploadChunks"] = dual(2, (self: Upload, actor: Member) => {
    const perform: {
      (
        upload: Upload
      ): (
        actor: Member
      ) => Effect.Effect<ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow> }>>
      (
        actor: Member,
        upload: Upload
      ): Effect.Effect<ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow> }>>
    } = dual(
      2,
      Effect.fnUntraced(function* (
        actor: Member,
        upload: Upload
      ): Effect.fn.Return<ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow> }>> {
        const state = yield* Ref.get(ref)
        return O.match(uploadOf(state, actor, upload.id), {
          onNone: A.empty,
          onSome: (found) =>
            A.sort(
              found.chunks,
              Order.mapInput(Order.Number, (chunk: { readonly seq: number }) => chunk.seq)
            )
        })
      })
    )
    return perform(actor, self)
  })
  const finishUpload: ImportStoreShape["finishUpload"] = dual(3, (self: Upload, actor: Member, needsAtStart: number) =>
    finishUploadBy(actor, self, needsAtStart)
  )
  const discardUpload: ImportStoreShape["discardUpload"] = dual(2, (self: string, actor: Member) => {
    const perform: {
      (id: string): (actor: Member) => Effect.Effect<boolean>
      (actor: Member, id: string): Effect.Effect<boolean>
    } = dual(
      2,
      Effect.fnUntraced(function* (actor: Member, id: string): Effect.fn.Return<boolean> {
        return yield* Ref.modify(ref, (state): readonly [boolean, CatalogState] =>
          O.match(uploadOf(state, actor, id), {
            onNone: () => [false, state],
            onSome: (found) => [
              true,
              Struct.assign(state, { uploads: A.filter(state.uploads, (entry) => entry !== found) })
            ]
          })
        )
      })
    )
    return perform(actor, self)
  })
  return { startedUpload, beginUpload, findUpload, putChunk, uploadChunks, finishUpload, discardUpload }
}
