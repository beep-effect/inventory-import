/**
 * What `DraftStoreD1` answers when the store changes between two of its reads. The pieces of an upload move to the
 * import when it is staged, between the list of the pieces and the reads of their rows: the file is then read from the
 * import, whole. The second look must list the pieces the first one did: one that is gone, once or again, is a refused
 * read, never a shorter file, and so is an import removed before its rows were read. And a matching stored between a
 * review's two reads leaves the review as it was.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SqlClient from "effect/sql/SqlClient"

import type { D1Shape, Pending } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { reviewedImport } from "@inventory/catalog-domain/Confirm/ConfirmPress.rules"
import { reviewDraft } from "@inventory/catalog-domain/Draft/DraftReview.rules"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
import { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
import { ActedWrite, DraftWrite, StagedWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import type { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { databaseServices } from "./support/database.ts"
import { editor } from "./support/editor.ts"
import { head } from "./support/imports.ts"

const { organizationId } = editor

/** What happens after each of the next batches, one for each batch, in order; nothing once they are used up. */
export interface AfterBatchShape {
  readonly next: MutableRef.MutableRef<ReadonlyArray<Effect.Effect<void>>>
}

class AfterBatch extends Context.Service<AfterBatch, AfterBatchShape>()(
  "@inventory/catalog-host/test/DraftStoreMoved.slow.test/AfterBatch"
) {}

const watched = Layer.effectContext(
  Effect.gen(function* () {
    const { batch: send, run } = yield* D1
    const next = MutableRef.make<ReadonlyArray<Effect.Effect<void>>>([])
    const batch: D1Shape["batch"] = <const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
      queries: Queries
    ) =>
      Effect.tap(send(queries), () => {
        const waiting = MutableRef.get(next)
        MutableRef.set(next, A.drop(waiting, 1))
        return Effect.all(A.take(waiting, 1), { concurrency: 1, discard: true })
      })
    return Context.make(D1, D1.of({ run, batch })).pipe(Context.add(AfterBatch, { next }))
  })
)
const fixture = DraftStoreD1.pipe(
  Layer.merge(ImportStoreD1),
  Layer.provideMerge(watched),
  Layer.provideMerge(databaseServices)
)

const labels = ["sku", "Alt code", "name"] as const
const heading = StagedHead.make(
  Struct.assign(head, {
    columns: A.map(labels, (label, index) =>
      StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
    )
  })
)
const cellOf = (text: string) => StagedCell.make({ text, shown: O.none() })
const longText = Str.repeat(30_000)("a")
/** Pieces of 40 rows whose texts are so long that no two of them are read together. */
const pieces = A.makeBy(3, (piece) =>
  A.makeBy(40, (line) =>
    StagedRow.make({
      rowNumber: piece * 40 + line + 2,
      cells: [cellOf(`AAA-${piece}-${line}`), cellOf(`BBB-${piece}-${line}`), cellOf(longText)]
    })
  )
)

/** The file sent up whole, its staging still to come. */
const sentUp = Effect.fnUntraced(function* (key: string): Effect.fn.Return<Upload, StorageUnavailable, ImportStore> {
  const imports = yield* ImportStore
  const asked = { rowCount: 120, chunkCount: pieces.length }
  const begun = yield* imports.beginUpload(heading, editor, UploadKey.make(key), asked)
  const id = yield* Effect.fromResult(begun).pipe(Effect.orDie)
  const found = yield* imports.findUpload(id, editor)
  const upload = yield* Effect.fromOption(found).pipe(Effect.orDie)
  yield* Effect.forEach(
    pieces,
    (rows, seq) => Effect.map(imports.putChunk(upload, editor, seq, rows), (put) => assertSuccess(put, undefined)),
    { concurrency: 1 }
  )
  return upload
})
const pendingOf = (upload: Upload) => ({ importId: upload.id, staging: O.some({ organizationId, by: editor.id }) })
const whole = StagedTable.make(Struct.assign(heading, { rows: A.flatten(pieces) }))

/** The staging of the upload, which moves its pieces to the import. */
const staging = (upload: Upload): Effect.Effect<Effect.Effect<void>, never, ImportStore> =>
  Effect.map(ImportStore, (imports) =>
    imports.finishUpload(upload, editor, 0).pipe(
      Effect.map((finished) => assertTrue(finished, "the upload must be staged")),
      Effect.orDie
    )
  )

layer(fixture)("D1 draft comparison while the store changes", (it) => {
  // Breaks without `lookedAgain`'s second look, or when `readerOf` takes the rows it finds for the rows listed.
  it.effect(
    "reads the whole file from the import when the upload is staged after its pieces were listed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, DraftStore | ImportStore | AfterBatch> {
      const drafts = yield* DraftStore
      const { next } = yield* AfterBatch
      const upload = yield* sentUp("10000000-0000-4000-8000-000000000031")
      const before = yield* drafts.comparedInFull(pendingOf(upload))
      expect(before.table).toEqual(O.some(whole))
      const stage = yield* staging(upload)
      MutableRef.set(next, [stage])
      const during = yield* drafts.comparedInFull(pendingOf(upload))
      expect(MutableRef.get(next)).toEqual([])
      expect(during.table).toEqual(O.some(whole))
      const given = yield* drafts.compared(pendingOf(upload))
      expect(O.map(given.table, ({ rows }) => A.map(rows, ({ cells }) => cells[1]))).toEqual(
        O.some(A.makeBy(120, () => "Filled"))
      )
    })
  )

  // Breaks when `lookedAgain` does not hand the first list to the second look, or `readerOf` does not compare the two.
  it.effect.each([
    { what: "in the first look alone", key: "32", gone: [2] },
    { what: "in both looks", key: "34", gone: [2, 1] }
  ])(
    "refuses the read when a piece is gone $what, and never answers a shorter file",
    Effect.fnUntraced(function* ({
      gone,
      key
    }): Effect.fn.Return<void, StorageUnavailable, DraftStore | ImportStore | AfterBatch | SqlClient.SqlClient> {
      const drafts = yield* DraftStore
      const sql = yield* SqlClient.SqlClient
      const { next } = yield* AfterBatch
      const upload = yield* sentUp(`10000000-0000-4000-8000-0000000000${key}`)
      const drop = (seq: number): Effect.Effect<void> =>
        sql`DELETE FROM importUploadChunk WHERE uploadId = ${upload.id} AND seq = ${seq}`.pipe(
          Effect.asVoid,
          Effect.orDie
        )
      MutableRef.set(next, A.map(gone, drop))
      const refused = yield* drafts.compared(pendingOf(upload)).pipe(Effect.flip, Effect.orDie)
      expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
      expect(MutableRef.get(next)).toEqual([])
    })
  )

  // The first two of each read break when it takes an empty list for a file with no row (`readStored`), the last two when
  // a listed piece that is gone is not turned into a refused read (`lookedAgain`).
  it.effect.each([
    { read: "table", what: "removed after its draft was read", key: "35", from: 0, pause: false },
    { read: "table", what: "removed after its pieces were listed", key: "36", from: 0, pause: true },
    { read: "table", what: "with its last piece gone since the list", key: "37", from: 2, pause: true },
    { read: "tableJson", what: "removed after its draft was read", key: "38", from: 0, pause: false },
    { read: "tableJson", what: "removed after its pieces were listed", key: "39", from: 0, pause: true },
    { read: "tableJson", what: "with its last piece gone since the list", key: "40", from: 2, pause: true }
  ] as const)(
    "$read refuses the file of an import $what, and never answers an empty or shorter one",
    Effect.fnUntraced(function* ({
      from,
      key,
      pause,
      read
    }): Effect.fn.Return<void, StorageUnavailable, ImportStore | AfterBatch | SqlClient.SqlClient> {
      const imports = yield* ImportStore
      const sql = yield* SqlClient.SqlClient
      const { next } = yield* AfterBatch
      const upload = yield* sentUp(`10000000-0000-4000-8000-0000000000${key}`)
      const stage = yield* staging(upload)
      yield* stage
      const found = yield* imports.find(upload.id, organizationId)
      const draft = yield* Effect.fromOption(found).pipe(Effect.orDie)
      const stored = yield* imports.table(draft, organizationId)
      expect(stored).toEqual(whole)
      const removal = sql`DELETE FROM importChunk WHERE importId = ${upload.id} AND seq >= ${from}`.pipe(
        Effect.asVoid,
        Effect.orDie
      )
      yield* pause ? Effect.sync(() => MutableRef.set(next, [removal])) : removal
      const reads = {
        table: Effect.asVoid(imports.table(draft, organizationId)),
        tableJson: Effect.asVoid(imports.tableJson(draft, organizationId))
      }
      const refused = yield* Effect.result(reads[read])
      expect(refused).toEqual(Result.fail(StorageUnavailable.make({ during: "Read" })))
      expect(MutableRef.get(next)).toEqual([])
    })
  )

  // Breaks when `compared` leaves out the stored matchings, or when `readReviewed` reads the place after the file.
  it.effect(
    "reviews under the matchings read first when another is stored before the file is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, DraftStore | ImportStore> {
      const drafts = yield* DraftStore
      const upload = yield* sentUp("10000000-0000-4000-8000-000000000033")
      const importId = upload.id
      const stage = yield* staging(upload)
      yield* stage
      const matched = (input: { readonly matching: number; readonly sku: ReadonlyArray<number> }) =>
        DraftFact.cases.Matched.make({
          matching: input.matching,
          change: input.matching,
          columns: O.getOrThrow(
            ColumnsText.encodeOption(
              fieldColumnsOf(
                matchColumns({
                  table: whole,
                  choices: A.map(input.sku, (index) =>
                    MappingChoice.make({ field: "sku", column: O.some(index), by: "Person", at: 1 })
                  )
                })
              )
            )
          )
        })
      const activity = DraftUploadActivity.make({ by: editor.id, action: "UploadedAFile", detail: "Fixture moved" })
      const writeOf = (input: Pick<DraftWrite, "kind" | "facts"> & { readonly seq: number }) =>
        DraftWrite.make({
          importId,
          kind: input.kind,
          facts: input.facts,
          place: InputPlace.make({ stream: `Import/${importId}`, seq: input.seq }),
          at: DraftPlace.make({ change: input.seq - 1, standing: "Open" }),
          decisions: [],
          cleared: [],
          history: [],
          takenBack: [],
          decisionHistory: O.none()
        })
      const start = DraftStart.make({ organizationId, fileName: heading.fileName, needsAtStart: 0, activity })
      yield* drafts.write([
        writeOf({
          seq: 1,
          kind: StagedWrite.make({ start, fromUpload: false }),
          facts: [matched({ matching: 0, sku: [] })]
        })
      ])
      const before = yield* reviewedImport({ importId })
      const early = yield* drafts.compared({ importId })
      const matchOnce = yield* Effect.cached(
        drafts.write([writeOf({ seq: 2, kind: ActedWrite.make({}), facts: [matched({ matching: 1, sku: [1] })] })])
      )
      const racing = DraftStore.of(
        Struct.assign(drafts, {
          facts: (id: Parameters<typeof drafts.facts>[0]) => Effect.tap(drafts.facts(id), matchOnce),
          compared: (asked: Parameters<typeof drafts.compared>[0]) => Effect.tap(drafts.compared(asked), matchOnce)
        })
      )
      const during = yield* reviewedImport({ importId }).pipe(Effect.provideService(DraftStore, racing))
      expect(during.current).toEqual(before.current)
      const after = yield* reviewedImport({ importId })
      expect(after.choices).toHaveLength(1)
      // The same reads the other way round: the file as it was before the matching, reviewed under it.
      const written = yield* drafts.read(importId)
      const facts = yield* drafts.facts(importId)
      const wrongWay = yield* Effect.sync(() =>
        A.length(reviewDraft({ written, facts, compared: early }).current.rows)
      ).pipe(Effect.catchDefect((defect) => Effect.succeed(String(defect))))
      expect(wrongWay).toContain("the text of column 2 was not kept, and a review reads SKU from it")
    })
  )
})
