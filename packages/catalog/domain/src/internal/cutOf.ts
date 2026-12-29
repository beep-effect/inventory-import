/**
 * What a store in memory holds for an organization, as the two sides of a comparison write it down.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import type { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { UnreadableItem } from "../Comparison/UnreadableItem.rejection.ts"

/**
 * The count and digest of the items, at the place the head names
 *
 * @category converting
 */
export const cutOf = Effect.fnUntraced(function* (input: {
  readonly digest: Digest.Digest["Service"]
  readonly head: ScopeHead
  readonly items: ReadonlyArray<ItemFields>
}): Effect.fn.Return<SourceCut, UnreadableItem> {
  const { head, items } = input
  const digest = yield* comparisonDigest({ organizationId: head.organizationId, items }).pipe(
    Effect.provideService(Digest.Digest, input.digest),
    Effect.mapError(() => UnreadableItem.make({}))
  )
  return SourceCut.make(Struct.assign(head, { count: items.length, digest }))
})
