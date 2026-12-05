import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"

import { loadSampleItems } from "../../source/SampleItems.layer.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../../source/ScratchItems.layer.ts"
import { ItemSample, ScratchItems } from "../../source/ScratchItems.query.ts"

it.effect(
  "loads the Ready rows from both files as StoredItem values",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | FileProblem | FileMoved | ChunkNotLoaded> {
    const { Messy, Clean } = yield* loadSampleItems()
    expect(Messy).toHaveLength(155)
    expect(Clean).toHaveLength(25)
    for (const rows of [Messy, Clean]) {
      const items = S.Array(StoredItem)
      const encoded = yield* S.encodeEffect(items)(rows)
      const decoded = yield* S.decodeEffect(items)(encoded)
      expect(decoded).toEqual(rows)
    }
  })
)

layer(scratchItemsLayer)("ScratchItems", (it) => {
  it.effect(
    "reads the selected sample through the hosted query and follows its cursors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      expect(ScratchItems.definition.success).toBe(StoredItem)
      const api = yield* ScratchItemsApi.clientInProcess
      const input = { sample: ItemSample.Enum.Clean }
      const first = yield* api.ScratchItems(input, { take: 10 })
      const skuOf = (row: StoredItem) => row.sku
      expect(first.entries).toHaveLength(10)
      expect(first.entries[0]?.sku).toBe("SHH-9574")
      expect(first.cursor).toBe(first.entries[9]?.id)
      const all = yield* Stream.runCollect(api.ScratchItems.entries(input, { take: 10 }))
      expect(all).toHaveLength(25)
      expect(A.map(A.take(all, 10), skuOf)).toEqual(A.map(first.entries, skuOf))
    })
  )
})
