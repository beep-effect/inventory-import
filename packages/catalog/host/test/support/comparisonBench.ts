/**
 * What the shared tests of the inventory's copy write to, and the in-memory layers they run on first. An adapter's
 * test gives the same tests its own layer: a bench that writes to its database, and the adapter in place of the twin.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { InventoryMemory, changeLogMemory } from "@inventory/catalog-domain/Comparison/ChangeLog.memory"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import type { CopyRows } from "@inventory/catalog-domain/Comparison/ComparisonCopy.memory"
import { ComparisonCopyMemory } from "@inventory/catalog-domain/Comparison/ComparisonCopy.memory"
import type { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { ReconciliationMemory } from "@inventory/catalog-domain/Comparison/Reconciliation.memory"
import type { Reconciliation } from "@inventory/catalog-domain/Comparison/Reconciliation.port"
import { ShapeScopeMemory } from "@inventory/catalog-domain/Comparison/ShapeScope.memory"
import type { ShapeScope } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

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

/** The same item with a NUL and an unpaired surrogate in its texts, which an item may hold and PostgreSQL may not. */
export const awkwardItemOf = Effect.fnUntraced(function* (input: {
  readonly sku: string
  readonly unitCost: string
}): Effect.fn.Return<ItemFields, S.SchemaError> {
  const item = yield* itemOf(input)
  const name = "Nut \u0000 M8 \ud83d"
  return ItemFields.make(Struct.assign(item, { name, description: O.some("\udd29 zinc \u0000") }))
})

/** Where the log of an organization that exists stands. */
export const opened = Effect.fnUntraced(function* (
  organizationId: OrganizationId
): Effect.fn.Return<ScopeHead, StorageUnavailable | Cause.NoSuchElementError, ChangeLog> {
  const log = yield* ChangeLog
  const head = yield* log.open(organizationId)
  return yield* Effect.fromOption(head)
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
  | CopyRows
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
