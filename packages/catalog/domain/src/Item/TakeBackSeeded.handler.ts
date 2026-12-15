/**
 * After a take-back of an import the catalog's model has no record of (staged before it) is written to the stored
 * records, removes from the model the copies the seed made of that import's items that the stored records no longer
 * hold, so the Items page, which reads the model alone, shows what is stored. The one thing not to break: an item the
 * stored records still hold (a changed record the take-back kept and named) is never removed from the model.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { HeldItems } from "./HeldItems.port.ts"
import * as RemoveItem from "./commands/RemoveItem.command.ts"
import { ItemInstanceId } from "./values/ItemInstance.value.ts"
import type { ItemRow } from "./values/ItemRow.value.ts"
import { SeededRemoval, SeededTakeBack, nothingTakenBack } from "./values/SeededTakeBack.value.ts"

// Items sent side by side: each is its own instance, so their removals do not wait on one another.
const sendsAtOnce = 16

// The SKU's key an item's row names, with the row; none for an instance that does not read as one, which is left.
const withSku = (row: ItemRow): O.Option<readonly [ItemRow, string]> =>
  O.map(ItemInstanceId.decodeUnknownOption(row.item), ([, , sku]) => [row, sku] as const)

/**
 * Removes from the model each item it holds of the import that the stored records no longer hold, and answers what it
 * did.
 *
 * **Details**
 *
 * The items are read through `HeldItems` (what `ItemRows` stored of the import's creates: for an import the model has
 * no record of, the seed's copies), and `stored` answers which of their SKUs' keys the stored records still hold (on
 * the server, `ImportStore.storedAmong`). Each item the records no longer hold is sent `RemoveItem` on the version its row holds, through `remove`, under the id
 * `takeback-seeded/${takeBack}/${item}`, so the same take-back sent again is answered with the first receipts. What
 * each removal answered is counted; nothing an item answers fails the run.
 *
 * **Gotchas**
 *
 * Run it only after the take-back's write is stored: before it, every item still reads as held by the records and
 * nothing is removed.
 *
 * **Example** (Count the removals of a take-back that left nothing in the model)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { takeBackSeeded } from "@inventory/catalog-domain/Item/TakeBackSeeded.handler"
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { OrganizationId } from "@inventory/kernel/Ids"
 *
 * export const run = takeBackSeeded({
 *   organizationId: OrganizationId.make("org-1"),
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   takeBack: "10000000-0000-4000-8000-000000000020",
 *   stored: () => Effect.succeed([]),
 *   remove: () => Effect.succeed("Removed")
 * })
 * ```
 *
 * @category combinators
 */
export const takeBackSeeded = Effect.fn("TakeBackSeeded.run")(function* ({
  organizationId,
  importId,
  takeBack,
  stored,
  remove
}: {
  readonly organizationId: OrganizationId
  readonly importId: ImportId
  readonly takeBack: string
  readonly stored: (skuKeys: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>, StorageUnavailable>
  readonly remove: (removal: {
    readonly command: RemoveItem.Command
    readonly commandId: string
  }) => Effect.Effect<SeededRemoval>
}): Effect.fn.Return<SeededTakeBack, StorageUnavailable, HeldItems> {
  const held = yield* HeldItems
  const reached = yield* held.ofImport({ organizationId, importId })
  const rows = A.getSomes(A.map(reached.created, withSku))
  // The model holds none of the import's items: nothing to compare, and nothing is sent.
  if (A.isReadonlyArrayEmpty(rows)) return nothingTakenBack
  const storedSkus = yield* stored(A.dedupe(A.map(rows, ([, sku]) => sku)))
  const storedKeys = HashSet.fromIterable(storedSkus)
  const gone = A.filter(rows, ([, sku]) => !HashSet.has(storedKeys, sku))
  const answers = yield* Effect.forEach(
    gone,
    ([row, sku]) =>
      remove({
        command: RemoveItem.Command.make({ organizationId, sku, after: row.version, importId }),
        commandId: `takeback-seeded/${takeBack}/${row.item}`
      }),
    { concurrency: sendsAtOnce }
  )
  return SeededTakeBack.make({
    removed: A.countBy(answers, SeededRemoval.is.Removed),
    kept: A.countBy(answers, SeededRemoval.is.Kept),
    refused: A.countBy(answers, SeededRemoval.is.Refused),
    stillStored: rows.length - gone.length
  })
})
