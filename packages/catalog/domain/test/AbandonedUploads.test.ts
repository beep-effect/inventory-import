/**
 * Beginning another upload deletes nothing: an upload left unfinished ends by its own deadline, in the model.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as TestClock from "effect/testing/TestClock"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { dana, tableOf } from "./support.ts"

const { rows, ...header } = tableOf({ fileName: "items.csv", lines: [{ sku: "SKU-1" }] })
const head = StagedHead.make(header)
const counts = { rowCount: rows.length, chunkCount: 1 }

layer(catalogMemory)("unfinished uploads in memory", (it) => {
  it.effect(
    "keeps an unfinished upload through a later begin, however old it is, and names it by its key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FileProblem | StorageUnavailable, ImportStore> {
      const store = yield* ImportStore
      const begin = (key: string) =>
        store.beginUpload(head, dana, UploadKey.make(key), counts).pipe(Effect.flatMap(Effect.fromResult))

      yield* TestClock.setTime(Date.UTC(2026, 10, 29))
      const first = yield* begin("first")
      yield* TestClock.adjust("2 hours")
      const second = yield* begin("second")
      const seen1 = yield* store.findUpload(first, dana)
      yield* Effect.fromOption(seen1).pipe(Effect.orDie)
      const seen2 = yield* store.findUpload(second, dana)
      yield* Effect.fromOption(seen2).pipe(Effect.orDie)
      const seen3 = yield* store.startedUpload({ key: UploadKey.make("first"), actor: dana })
      expect(seen3).toEqual(O.some(first))
      const seen4 = yield* store.startedUpload({ key: UploadKey.make("never"), actor: dana })
      expect(seen4).toEqual(O.none())
    })
  )
})
