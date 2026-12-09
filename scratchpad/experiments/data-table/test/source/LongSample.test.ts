import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"

import { skuPattern } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"

import { heldSamples, longCopies, repeatSample } from "../../source/LongSample.rules.ts"
import { loadSampleItems } from "../../source/SampleItems.layer.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../../source/ScratchItems.layer.ts"
import { ItemSample } from "../../source/ScratchItems.query.ts"

const distinct = (values: ReadonlyArray<string>): number => HashSet.size(HashSet.fromIterable(values))

// How many names repeat one before them: a copy keeps exactly the held sample's.
const repeats = (names: ReadonlyArray<string>): number => names.length - distinct(names)

// The copy a row belongs to, from its id: a held row's is the first, a copy's is in its last twelve digits.
const copyOf = (item: StoredItem): string =>
  Str.startsWith("00000003")(item.id) ? `${Math.floor(Number(Str.takeRight(item.id, 12)) / 1000)}` : "1"

const prefix = (item: StoredItem): string => Str.takeLeft(item.sku, 3)

it.effect(
  "repeats the messy sample 97 times: 15,035 items whose ids and SKUs are all distinct and whose copies share no name",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | FileProblem | FileMoved | ChunkNotLoaded> {
    const { Messy } = yield* loadSampleItems()
    const long = repeatSample(Messy, longCopies)
    expect(long).toHaveLength(155 * 97)
    expect(long.length).toBe(15_035)
    // Copy 1 is the held rows themselves.
    expect(A.take(long, Messy.length)).toEqual(Messy)
    expect(distinct(A.map(long, (item) => item.id))).toBe(15_035)
    expect(distinct(A.map(long, (item) => item.sku))).toBe(15_035)
    expect(A.every(long, (item) => skuPattern.test(item.sku))).toBe(true)
    // Within a copy the names repeat exactly as the held sample's do; across copies no name is shared.
    const heldRepeats = repeats(A.map(Messy, (item) => item.name))
    const byCopy = A.groupBy(long, copyOf)
    expect(R.keys(byCopy)).toHaveLength(97)
    for (const copy of R.values(byCopy)) expect(repeats(A.map(copy, (item) => item.name))).toBe(heldRepeats)
    expect(repeats(A.map(long, (item) => item.name))).toBe(heldRepeats * 97)
    const owner = HashMap.fromIterable(A.map(long, (item) => [item.name, copyOf(item)] as const))
    expect(A.every(long, (item) => HashMap.get(owner, item.name).pipe(O.getOrThrow) === copyOf(item))).toBe(true)
    // Every row decodes as a stored item, and the sums are 97 times the messy sample's.
    const items = S.Array(StoredItem)
    const encoded = yield* S.encodeEffect(items)(long)
    const decoded = yield* S.decodeEffect(items)(encoded)
    expect(decoded).toEqual(long)
    const quantity = (rows: ReadonlyArray<StoredItem>) => A.reduce(rows, 0, (sum, item) => sum + item.quantityOnHand)
    expect(quantity(long)).toBe(97 * quantity(Messy))
    const cost = (rows: ReadonlyArray<StoredItem>) =>
      A.reduce(rows, BigDecimal.fromNumberUnsafe(0), (sum, item) => BigDecimal.sum(sum, item.unitCost))
    expect(BigDecimal.equals(cost(long), BigDecimal.multiply(cost(Messy), BigDecimal.fromNumberUnsafe(97)))).toBe(true)
    // No copy's SKU starts as a held one does.
    const heldPrefixes = HashSet.fromIterable(A.map(Messy, prefix))
    expect(A.every(A.drop(long, Messy.length), (item) => !HashSet.has(heldPrefixes, prefix(item)))).toBe(true)
  })
)

it("repeats nothing from no rows", () => {
  expect(repeatSample([], 3)).toEqual([])
})

it.effect(
  "the store holds the two files as read and the long sample made from the messy one",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | FileProblem | FileMoved | ChunkNotLoaded> {
    const files = yield* loadSampleItems()
    const held = heldSamples(files, 3)
    expect(held.Messy).toBe(files.Messy)
    expect(held.Clean).toBe(files.Clean)
    expect(held.Long).toEqual(repeatSample(files.Messy, 3))
    expect(heldSamples(3)(files).Long).toHaveLength(3 * files.Messy.length)
  })
)

layer(scratchItemsLayer)("the long sample through the query", (it) => {
  it.effect(
    "reads all 15,035 items, page by page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const api = yield* ScratchItemsApi.clientInProcess
      const all = yield* Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Long }))
      expect(all).toHaveLength(15_035)
      expect(all[155]?.name).toBe(`${all[0]?.name} (2)`)
    })
  )
})
