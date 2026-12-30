/**
 * The upload's endpoints record the fact before they write or delete: a begin sends the upload's beginning while no
 * row of it is stored, and stores the row under the id it sent; a begin sent again with its key sends the same id;
 * a cancel sends the cancelling while the row is still there; and a beginning that cannot be recorded stores nothing.
 * The row is stored only for an upload on its way: a begin that arrives after the end stores none, and one whose upload
 * ends while the row is being stored takes the row away again, unless it holds the pieces of a finished import.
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

import type { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { UploadChunk, uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import type { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { CatalogMemoryRef } from "@inventory/catalog-domain/Catalog.memory"
import { nextDelivery } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { begun, started } from "@inventory/catalog-domain/Delivery/DraftSharing.rules"
import { NextDelivery } from "@inventory/catalog-domain/Delivery/values/NextDelivery.value"
import { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { UploadCommandsShape } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { UploadCommands } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogOverTwin } from "./modelOverTwin.ts"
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
  /** What the model answers the next beginnings with, in order. The last one is answered from then on. */
  readonly standings: Ref.Ref<A.NonEmptyReadonlyArray<UploadStanding>>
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
    const standings = yield* Ref.make<A.NonEmptyReadonlyArray<UploadStanding>>([UploadStanding.Enum.Uploading])
    const record = Effect.fnUntraced(function* (seen: {
      readonly fact: Sent["fact"]
      readonly uploadId: ImportId
      readonly actor: Parameters<UploadCommandsShape["begun"]>[0]["actor"]
    }): Effect.fn.Return<void, StorageUnavailable> {
      if (yield* Ref.get(down)) return yield* StorageUnavailable.make({ during: "Write" })
      const row = yield* store.findUpload(seen.uploadId, seen.actor)
      yield* Ref.update(sent, A.append({ fact: seen.fact, uploadId: seen.uploadId, rowStored: O.isSome(row) }))
    })
    const begun: UploadCommandsShape["begun"] = Effect.fnUntraced(function* ({
      uploadId,
      actor
    }): Effect.fn.Return<UploadStanding, StorageUnavailable> {
      yield* record({ fact: "begun", uploadId, actor })
      return yield* Ref.modify(standings, (left) => {
        const later = A.tailNonEmpty(left)
        return [A.headNonEmpty(left), A.isReadonlyArrayNonEmpty(later) ? later : left]
      })
    })
    const discarded: UploadCommandsShape["discarded"] = ({ uploadId, actor }) =>
      record({ fact: "discarded", uploadId, actor })
    return Context.make(UploadCommands, UploadCommands.of({ begun, discarded })).pipe(
      Context.add(SentFacts, SentFacts.of({ sent, down, standings }))
    )
  })
)

const world = Layer.provideMerge(recording, catalogOverTwin)

const { rows, ...head } = stagedTableOf({
  fileName: "pieces.csv",
  headings: ["sku"],
  lines: [{ sku: "original" }]
})
const startOf = (key: string) => ({
  payload: { key: UploadKey.make(key), head: UploadHead.make(head), rowCount: 1, chunkCount: 1 }
})

/** A draft whose file is being shared for the first time. */
const sharing = started({
  draft: SharedDraft.make({
    draftId: Uuid.make("5c0e7a34-1b62-4d8f-a3c9-27e4f8b61d05"),
    sharing: Sharing.make({ state: SharingState.cases.Private.make({}) }),
    choices: []
  }),
  key: UploadKey.make("3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b3")
})

/** The key a draft's file is sent under next, or none when it is not to be sent. */
const keyOf = (draft: SharedDraft): O.Option<UploadKey> =>
  O.map(O.liftPredicate(nextDelivery(draft), NextDelivery.guards.Upload), ({ key }) => key)

type Failures = FileProblem | Forbidden | UploadKeyReused | StorageUnavailable
type Needs = Effect.Services<typeof importsEndpoints> | SentFacts | ImportStore

layer(Layer.merge(world, SecureRandom.layerWebCrypto), { buildPerTest: true })("the upload's fact first", (it) => {
  it.effect(
    "a begin sends the beginning before its row is stored, and a begin sent again with its key sends the same id",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FileProblem | Forbidden | UploadKeyReused | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | SentFacts | ImportStore
    > {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { sent } = yield* SentFacts
      const first = yield* imports.beginUpload(startOf("one-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect(first.stands).toBe("Uploading")
      // Sent once before the row, and asked once more after it.
      const seen1 = yield* Ref.get(sent)
      const sentFirst = [
        { fact: "begun", uploadId: first.id, rowStored: false },
        { fact: "begun", uploadId: first.id, rowStored: true }
      ]
      expect(seen1).toEqual(sentFirst)
      // The row is stored under the id the fact was sent with.
      const seen2 = yield* store.findUpload(first.id, marcus)
      yield* Effect.fromOption(seen2).pipe(Effect.orDie)
      const again = yield* imports.beginUpload(startOf("one-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect(again).toEqual(first)
      const seen3 = yield* Ref.get(sent)
      expect(seen3).toEqual([
        ...sentFirst,
        { fact: "begun", uploadId: first.id, rowStored: true },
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
      FileProblem | Forbidden | UploadKeyReused | StorageUnavailable,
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
      FileProblem | Forbidden | UploadKeyReused | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | SentFacts | ImportStore | CatalogMemoryRef
    > {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { down } = yield* SentFacts
      const start = yield* imports.beginUpload(startOf("kept-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      yield* Ref.set(down, true)
      const refused = yield* imports.beginUpload(startOf("lost-file")).pipe(as(marcus), Effect.result)
      expect(refused).toEqual(Result.fail(StorageUnavailable.make({ during: "Write" })))
      const memory = yield* CatalogMemoryRef
      const state = yield* Ref.get(memory)
      expect(A.map(state.uploads, (row) => row.key)).toEqual(["kept-file"])
      const kept = yield* imports.discardUpload({ params: { id: start.id } }).pipe(as(marcus), Effect.result)
      expect(kept).toEqual(Result.fail(StorageUnavailable.make({ during: "Write" })))
      const seen7 = yield* store.findUpload(start.id, marcus)
      yield* Effect.fromOption(seen7).pipe(Effect.orDie)
    })
  )

  // Breaks when the endpoint stores the row whatever the model answered: the ended upload would be on its way again.
  it.effect.each(["Finished", "Discarded", "Expired"] as const)(
    "a begin that arrives after its upload ended as %s says so and stores no row",
    Effect.fnUntraced(function* (ended: UploadStanding): Effect.fn.Return<void, Failures, Needs> {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { standings } = yield* SentFacts
      yield* Ref.set(standings, [ended])
      const late = yield* imports.beginUpload(startOf("late-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect(late.stands).toBe(ended)
      const row = yield* store.findUpload(late.id, marcus)
      assertNone(row)
    })
  )

  // Breaks when the standing is not asked again after the row is stored: a row would stay that nothing ever ends.
  it.effect.each(["Finished", "Discarded", "Expired"] as const)(
    "a begin whose upload ends as %s while its row is being stored leaves no row",
    Effect.fnUntraced(function* (ended: UploadStanding): Effect.fn.Return<void, Failures, Needs> {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { standings } = yield* SentFacts
      yield* Ref.set(standings, [UploadStanding.Enum.Uploading, ended])
      const late = yield* imports.beginUpload(startOf("late-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      expect(late.stands).toBe(ended)
      const row = yield* store.findUpload(late.id, marcus)
      assertNone(row)
    })
  )

  // Breaks when the key a device sends the file under next is not bound to one new upload: the file would be refused,
  // answered for the upload that ended, or stored once for each time the device asked.
  it.effect.each(["Discarded", "Expired"] as const)(
    "a file whose upload ended as %s is sent again as one new upload, also after the device lost its last save",
    Effect.fnUntraced(function* (ended: UploadStanding): Effect.fn.Return<void, Failures, Needs> {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { standings } = yield* SentFacts
      const asked = Effect.fnUntraced(function* (
        draft: SharedDraft
      ): Effect.fn.Return<
        { readonly draft: SharedDraft; readonly id: ImportId },
        Failures,
        Effect.Services<typeof importsEndpoints>
      > {
        const key = yield* Effect.fromOption(keyOf(draft)).pipe(Effect.orDie)
        const answer = yield* imports.beginUpload(startOf(key)).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
        return { draft: begun({ draft, key, answer }), id: answer.id }
      })
      const upload = Effect.fnUntraced(function* (): Effect.fn.Return<
        { readonly first: ImportId; readonly second: ImportId },
        Failures,
        Effect.Services<typeof importsEndpoints>
      > {
        yield* Ref.set(standings, [ended])
        const first = yield* asked(sharing)
        yield* Ref.set(standings, [UploadStanding.Enum.Uploading])
        const second = yield* asked(first.draft)
        expect(second.draft.sharing.state).toMatchObject({ kind: "Uploading", uploadId: O.some(second.id) })
        return { first: first.id, second: second.id }
      })
      const once = yield* upload()
      expect(once.second).not.toBe(once.first)
      const fromTheOldSave = yield* upload()
      expect(fromTheOldSave).toEqual(once)
      const row = yield* store.findUpload(once.second, marcus)
      yield* Effect.fromOption(row).pipe(Effect.orDie)
    })
  )

  // Breaks when a finished upload's row is deleted whatever it holds: the import would lose the rows of its file.
  it.effect(
    "a begin that finds its upload finished keeps the pieces the import is still to be written from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures | UploadNotFound, Needs> {
      const imports = yield* importsEndpoints
      const store = yield* ImportStore
      const { standings } = yield* SentFacts
      const begin = imports.beginUpload(startOf("one-file")).pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      const first = yield* begin
      yield* imports
        .putChunk({ params: { id: first.id }, payload: UploadChunk.make({ seq: 0, rows }) })
        .pipe(as(marcus), Effect.flatMap(Effect.fromResult))
      yield* Ref.set(standings, [UploadStanding.Enum.Uploading, UploadStanding.Enum.Finished])
      const again = yield* begin
      expect(again).toEqual({ id: first.id, stands: "Finished" })
      const row = yield* store.findUpload(first.id, marcus)
      const upload = yield* Effect.fromOption(row).pipe(Effect.orDie)
      const pieces = yield* store.uploadChunks(upload, marcus)
      expect(pieces).toEqual([{ seq: 0, rows }])
    })
  )
})
