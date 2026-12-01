/**
 * Beginning another upload clears unfinished uploads once they are more than an hour old.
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

layer(catalogMemory)("abandoned uploads in memory", (it) => {
  it.effect(
    "keeps an unfinished upload at one hour and clears it on the next begin after that",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FileProblem | StorageUnavailable, ImportStore> {
      const store = yield* ImportStore
      const begin = (key: string) =>
        store.beginUpload(head, dana, UploadKey.make(key), counts).pipe(Effect.flatMap(Effect.fromResult))

      yield* TestClock.setTime(Date.UTC(2026, 10, 29))
      const first = yield* begin("first")
      yield* TestClock.adjust("1 hour")
      const second = yield* begin("second")
      const atTheHour = yield* store.findUpload(first, dana)
      expect(O.isSome(atTheHour)).toBe(true)

      yield* TestClock.adjust(1)
      yield* begin("third")
      const expired = yield* store.findUpload(first, dana)
      const fresh = yield* store.findUpload(second, dana)
      expect(expired).toEqual(O.none())
      expect(O.isSome(fresh)).toBe(true)
    })
  )
})
