/**
 * The upload's endpoints record the fact before they write or delete: a begin sends the upload's beginning while no
 * row of it is stored, and stores the row under the id it sent; a begin sent again with its key sends the same id;
 * a cancel sends the cancelling while the row is still there; and a beginning that cannot be recorded stores nothing.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { UploadCommandsShape } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { UploadCommands } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, marcus, stagedTableOf } from "./support.ts"

/** One fact the endpoints sent, and whether the upload's row was stored when it was sent. */
interface Sent {
  readonly fact: "begun" | "discarded"
  readonly uploadId: ImportId
  readonly rowStored: boolean
}

interface SentFactsShape {
  /** Every fact sent, in order. */
  readonly sent: Ref.Ref<ReadonlyArray<Sent>>
  /** While true, the model cannot be reached: every fact fails as the records not reached for a write. */
  readonly down: Ref.Ref<boolean>
}

/** What the recording port saw, for a test to read. */
class SentFacts extends Context.Service<SentFacts, SentFactsShape>()(
  "@inventory/catalog-domain/test/UploadRecordedFirst.test/SentFacts"
) {}

/** A port that records each fact with what the store held at that moment, in place of the model. */
const recording = Layer.effectContext(
  Effect.gen(function* () {
    const store = yield* ImportStore
    const sent = yield* Ref.make<ReadonlyArray<Sent>>([])
    const down = yield* Ref.make(false)
    const record = Effect.fnUntraced(function* (seen: {
      readonly fact: Sent["fact"]
      readonly uploadId: ImportId
      readonly actor: Parameters<UploadCommandsShape["begun"]>[0]["actor"]
    }): Effect.fn.Return<void, StorageUnavailable> {
      if (yield* Ref.get(down)) return yield* StorageUnavailable.make({ during: "Write" })
      const row = yield* store.findUpload(seen.uploadId, seen.actor)
      yield* Ref.update(sent, A.append({ fact: seen.fact, uploadId: seen.uploadId, rowStored: O.isSome(row) }))
    })
    const begun: UploadCommandsShape["begun"] = ({ uploadId, actor }) => record({ fact: "begun", uploadId, actor })
    const discarded: UploadCommandsShape["discarded"] = ({ uploadId, actor }) =>
      record({ fact: "discarded", uploadId, actor })
    return Context.make(UploadCommands, UploadCommands.of({ begun, discarded })).pipe(
      Context.add(SentFacts, SentFacts.of({ sent, down }))
    )
  })
)

const world = Layer.provideMerge(recording, catalogMemory)

const { rows: _rows, ...head } = stagedTableOf({
  fileName: "pieces.csv",
  headings: ["sku"],
  lines: [{ sku: "original" }]
})
const startOf = (key: string) => ({
  payload: { key: UploadKey.make(key), head: UploadHead.make(head), rowCount: 1, chunkCount: 1 }
})

layer(Layer.merge(world, SecureRandom.layerWebCrypto), { buildPerTest: true })("the upload's fact first", (it) => {
  it.effect(
    "a begin sends the beginning before its row is stored, and a begin sent again with its key sends the same id",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | SentFacts | ImportStore
    > {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { sent } = yield* SentFacts
      const first = yield* imports.beginUpload(startOf("one-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const seen1 = yield* Ref.get(sent)
      expect(seen1).toEqual([{ fact: "begun", uploadId: first.id, rowStored: false }])
      // The row is stored under the id the fact was sent with.
      const seen2 = yield* store.findUpload(first.id, marcus)
      yield* Effect.fromOption(seen2).pipe(Effect.orDie)
      const again = yield* imports.beginUpload(startOf("one-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect(again.id).toBe(first.id)
      const seen3 = yield* Ref.get(sent)
      expect(seen3).toEqual([
        { fact: "begun", uploadId: first.id, rowStored: false },
        { fact: "begun", uploadId: first.id, rowStored: true }
      ])
      // Another file takes another id.
      const other = yield* imports
        .beginUpload(startOf("other-file"))
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect(other.id).not.toBe(first.id)
    })
  )

  it.effect(
    "a cancel sends the cancelling while the row is still stored, then deletes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | SentFacts | ImportStore
    > {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { sent } = yield* SentFacts
      const start = yield* imports.beginUpload(startOf("one-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const discarded = yield* imports.discardUpload({ params: { id: start.id } }).pipe(as(marcus))
      expect(discarded).toEqual(uploadDiscard(true))
      const seen4 = yield* Ref.get(sent)
      expect(A.last(seen4)).toEqual(O.some({ fact: "discarded", uploadId: start.id, rowStored: true }))
      const seen5 = yield* store.findUpload(start.id, marcus)
      assertNone(seen5)
    })
  )

  it.effect(
    "a beginning that cannot be recorded stores no row, and a cancelling that cannot be recorded deletes none",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | SentFacts | ImportStore
    > {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { down } = yield* SentFacts
      const start = yield* imports.beginUpload(startOf("kept-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      yield* Ref.set(down, true)
      const refused = yield* imports.beginUpload(startOf("lost-file")).pipe(as(marcus), Effect.result)
      expect(refused).toEqual(Result.fail(StorageUnavailable.make({ during: "Write" })))
      const seen6 = yield* store.startedUpload({ key: UploadKey.make("lost-file"), actor: marcus })
      expect(seen6).toEqual(O.none())
      const kept = yield* imports.discardUpload({ params: { id: start.id } }).pipe(as(marcus), Effect.result)
      expect(kept).toEqual(Result.fail(StorageUnavailable.make({ during: "Write" })))
      const seen7 = yield* store.findUpload(start.id, marcus)
      yield* Effect.fromOption(seen7).pipe(Effect.orDie)
    })
  )
})
