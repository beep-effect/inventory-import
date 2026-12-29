/**
 * Works out the digest that the inventory and each copy of it compare. Every side must reach the same text from the
 * same items, whatever order it reads them in and however an older row spelled them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import type * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import type { OrganizationId } from "@inventory/kernel/Ids"

import { ItemFields } from "../Item/values/ItemFields.value.ts"
import { ComparisonDigest } from "./values/ComparisonDigest.value.ts"

const encoder = new TextEncoder()

const sha256 = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  return yield* digest.digestHex(Digest.sha256, encoder.encode(text))
})

const line = Effect.fnUntraced(function* (item: ItemFields): Effect.fn.Return<string, S.SchemaError, Digest.Digest> {
  const written = yield* ItemFields.FromJson.encodeEffect(item)
  const hash = yield* sha256(written)
  return `${item.sku} ${hash}`
})

/**
 * The digest of everything an organization stores
 *
 * **Details**
 *
 * Each item is written again from its decoded fields as JSON, in the order its schema declares them, and hashed with
 * SHA-256. The hashes are sorted by SKU and hashed together with the organization. Changing any field of any item
 * changes the digest. The order of the items does not.
 *
 * **Gotchas**
 *
 * Pass decoded items, never the stored text. Decoding tidies the tags of older rows, so a digest of the text would
 * tell apart two copies that mean the same. The digest covers no log position: the item table holds none.
 *
 * A change to the item's fields, or to their order, changes every digest. Give it a new version then.
 *
 * @category converting
 */
export const comparisonDigest = Effect.fnUntraced(function* (scope: {
  readonly organizationId: OrganizationId
  readonly items: ReadonlyArray<ItemFields>
}): Effect.fn.Return<ComparisonDigest, S.SchemaError, Digest.Digest> {
  const lines = yield* Effect.forEach(scope.items, line, { concurrency: 1 })
  const hash = yield* sha256(A.join([scope.organizationId, ...A.sort(lines, Order.String)], "\n"))
  return ComparisonDigest.make(`v1:${hash}`)
})
