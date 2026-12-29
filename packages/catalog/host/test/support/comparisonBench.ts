/**
 * What the shared tests of the inventory's copy write to, and the in-memory layers they run on first. An adapter's
 * test gives the same tests its own layer: a bench that writes to its database, and the adapter in place of the twin.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { InventoryMemory, changeLogMemory } from "@inventory/catalog-domain/Comparison/ChangeLog.memory"
import type { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { ComparisonCopyMemory } from "@inventory/catalog-domain/Comparison/ComparisonCopy.memory"
import type { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { ReconciliationMemory } from "@inventory/catalog-domain/Comparison/Reconciliation.memory"
import type { Reconciliation } from "@inventory/catalog-domain/Comparison/Reconciliation.port"
import { ShapeScopeMemory } from "@inventory/catalog-domain/Comparison/ShapeScope.memory"
import type { ShapeScope } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import { OrganizationId } from "@inventory/kernel/Ids"

/** Two seeded organizations. */
export const prairie = OrganizationId.make("org_prairie")
export const northline = OrganizationId.make("org_northline")

/** A stored item with this SKU and unit cost. */
export const itemOf = (input: {
  readonly sku: string
  readonly unitCost: string
}): Effect.Effect<ItemFields, S.SchemaError> =>
  ItemFields.decodeEffect({
    ...input,
    name: "Oak Foam Insert",
    description: null,
    category: "Packaging",
    uom: "EA",
    quantityOnHand: 12,
    reorderPoint: null,
    stocking: { kind: "Active" },
    lotTracked: false,
    tags: [],
    firstReceivedOn: null,
    dimensions: null,
    vendors: []
  })

/** Stores an item the way the inventory does, with its entry in the log. */
export const put = Effect.fnUntraced(function* (input: {
  readonly organizationId: OrganizationId
  readonly sku: string
  readonly unitCost: string
}): Effect.fn.Return<void, S.SchemaError, InventoryMemory> {
  const inventory = yield* InventoryMemory
  const fields = yield* itemOf(input)
  yield* inventory.put({ organizationId: input.organizationId, fields })
})

/** What the tests of the whole relay ask for. */
export type Feed =
  | InventoryMemory
  | ChangeLog
  | ComparisonCopy
  | Reconciliation
  | ShapeScope
  | Digest.Digest
  | SecureRandom.SecureRandom

const platform = Layer.merge(Digest.layerWebCrypto, SecureRandom.layerWebCrypto)

/** The in-memory feed, whole. */
export const feedMemory: Layer.Layer<Feed> = Layer.merge(ReconciliationMemory, ShapeScopeMemory).pipe(
  Layer.provideMerge(Layer.merge(changeLogMemory, ComparisonCopyMemory)),
  Layer.provideMerge(platform)
)
