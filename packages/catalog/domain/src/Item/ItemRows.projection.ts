/**
 * The stored rows of items, written from each item's own events (decision 17): its row on a create, the new record
 * and the copy of what was there on a replace, the record put back on a restore, and the row deleted on a removal.
 * Keyed by the item, so the handler is given one item's events at a time and in order, and each item is one batch
 * of the store: a batch never spans items. Delivery is at least once, so every write carries its event's place and
 * the store writes each place once (decision 18). It writes no audit line: an import's confirm and take-back keep
 * their one line each (decision 36), and the edit, with its own line, joins at move 4. A projection never sends a
 * command, so running it again over the history (a new `version`) acts on nothing but the store.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { storageInBackground } from "../internal/storageInBackground.ts"
import { Item } from "./Item.aggregate.ts"
import { ItemRowStore } from "./ItemRowStore.port.ts"
import * as ItemCreated from "./events/ItemCreated.event.ts"
import { ItemEvent } from "./events/ItemEvent.union.ts"
import * as ItemRemoved from "./events/ItemRemoved.event.ts"
import * as ItemReplaced from "./events/ItemReplaced.event.ts"
import * as ItemRestored from "./events/ItemRestored.event.ts"
import { ItemRow } from "./values/ItemRow.value.ts"
import { ItemRowWrite } from "./values/ItemRowWrite.value.ts"
import { ReplacedCopy } from "./values/ReplacedCopy.value.ts"
import { WritePlace } from "./values/WritePlace.value.ts"

/**
 * **Details**
 *
 * Every item's row, its replaced copies and its removal, from the item's four events, one item at a time.
 *
 * @category projections
 * @since 0.0.0
 */
export class ItemRows extends Domain.Projection(
  "ItemRows",
  {
    from: [Item],
    key: Item,
    on: [ItemCreated.Event, ItemReplaced.Event, ItemRestored.Event, ItemRemoved.Event]
  },
  { description: "Every item's stored row and the copies its replaces put aside, written from the item's events" }
) {}

/**
 * One input of `ItemRows`: an item's event, the item it is of, and its place.
 *
 * @category models
 * @since 0.0.0
 */
export type ItemRowsInput = Projection.InputOf<typeof ItemRows>

/**
 * What one input writes: the event read as it says, with the item from the key and the place from the envelope.
 *
 * @category behavior
 * @since 0.0.0
 */
export const writeOf = (input: ItemRowsInput): ItemRowWrite => {
  const item = input.key.id
  const place = WritePlace.make({ stream: input.envelope.stream, seq: input.envelope.seq })
  return ItemEvent.match(input.event, {
    ItemCreated: (e) =>
      ItemRowWrite.cases.Created.make({
        place,
        row: ItemRow.make({
          item,
          organizationId: e.organizationId,
          createdBy: e.createdBy,
          importId: e.importId,
          confirm: e.confirm,
          row: e.row,
          part: e.part,
          fields: e.fields,
          version: e.version
        })
      }),
    ItemReplaced: (e) =>
      ItemRowWrite.cases.Replaced.make({
        place,
        fields: e.fields,
        version: e.version,
        copy: ReplacedCopy.make({
          item,
          importId: e.importId,
          confirm: e.confirm,
          by: e.by,
          fields: e.was,
          version: e.wasVersion,
          replacedBy: e.version,
          restored: false
        })
      }),
    ItemRestored: (e) =>
      ItemRowWrite.cases.Restored.make({ place, item, importId: e.importId, fields: e.fields, version: e.version }),
    ItemRemoved: () => ItemRowWrite.cases.Removed.make({ place, item })
  })
}

/**
 * `ItemRows` on the store `ItemRowStore` gives: each batch, one item's inputs in order, is handed to the store as one
 * write. Version 1, the first; raise it when what a row holds changes, after the store is emptied or migrated.
 *
 * @category layers
 * @since 0.0.0
 */
export const ItemRowsLive = ItemRows.toLayer(
  Effect.gen(function* () {
    const store = yield* ItemRowStore
    return Effect.fn("ItemRows.write")(function* (
      batch: ReadonlyArray<ItemRowsInput>
    ): Effect.fn.Return<void, StorageUnavailable> {
      yield* store.write(A.map(batch, writeOf))
    }, storageInBackground)
  }),
  { version: 1 }
)
