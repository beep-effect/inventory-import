/**
 * The stored rows of items, written from each item's own events: its row on a create, the new record and the copy of
 * what was there on a replace, the record put back on a restore, the row deleted on a removal, and the record and
 * the aisle label a person's edit made. Keyed by the
 * organization the item's instance names, so a first import's new items reach one key, not one new key each, and the
 * handler is given up to 100 of an organization's events at once: several items, each item's events in their order.
 * Delivery is at least once, so every write carries its event's place and the store writes each place once. An edit carries
 * its member, commit time and audit attribution so the store can write its line and mirror the item in that batch.
 * Older events omit audit and keep their original Activity lines.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"

import { WritePlace } from "@inventory/kernel/EventPlace"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageInBackground } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import { Item } from "./Item.aggregate.ts"
import { ItemRowStore } from "./ItemRowStore.port.ts"
import { OrganizationKey } from "./ItemText.schema.ts"
import * as ItemCreated from "./events/ItemCreated.event.ts"
import * as ItemEdited from "./events/ItemEdited.event.ts"
import { ItemEvent } from "./events/ItemEvent.union.ts"
import * as ItemRemoved from "./events/ItemRemoved.event.ts"
import * as ItemReplaced from "./events/ItemReplaced.event.ts"
import * as ItemRestored from "./events/ItemRestored.event.ts"
import { createdAt } from "./values/CreatedOn.value.ts"
import { organizationOfItem } from "./values/ItemInstance.value.ts"
import { ItemRow } from "./values/ItemRow.value.ts"
import { ItemRowWrite } from "./values/ItemRowWrite.value.ts"
import { ReplacedCopy } from "./values/ReplacedCopy.value.ts"

/**
 * Every item's stored row and the copies its replaces put aside, written from the item's events
 *
 * **Details**
 *
 * Every item's row, its replaced copies, its removal and its edits, from the item's five events, one organization at
 * a time.
 *
 * **Gotchas**
 *
 * The key is read from the item's instance (`organizationOfItem`), never from the store. Every event reaches a key:
 * an instance that names no organization (`itemKeyOf` makes none) is routed under its own text, and the store dies on
 * its write with nothing written.
 *
 * @category models
 */
export class ItemRows extends Domain.Projection(
  "ItemRows",
  {
    from: [Item],
    key: OrganizationKey,
    keyOf: { Item: ({ source }) => organizationOfItem(source.id) },
    on: [ItemCreated.Event, ItemReplaced.Event, ItemRestored.Event, ItemRemoved.Event, ItemEdited.Event]
  },
  $I.named("ItemRows", {
    description: "Every item's stored row and the copies its replaces put aside, written from the item's events"
  })
) {}

/**
 * Waits until `ItemRows` has handled every receipt a piece of item writes or take-backs sent, in send order,
 * `concurrency` at once, each for at most `patience`.
 *
 * **Details**
 *
 * A wait that runs out fails with `ConsistencyTimeout`, which a saga's step tries again on its schedule.
 *
 * @category programs
 */
export const pieceCaughtUp = (options: {
  readonly progress: Projection.Progress
  readonly sent: ReadonlyArray<
    readonly [number, { readonly receipt: O.Option<Parameters<Projection.Progress["caughtUp"]>[0]> }]
  >
  readonly concurrency: number
  readonly patience: Duration.Input
}): Effect.Effect<void, Domain.ConsistencyTimeout> =>
  Effect.forEach(
    A.filterMap(
      options.sent,
      Filter.fromPredicateOption(([, one]) => one.receipt)
    ),
    (receipt) => options.progress.caughtUp(receipt, { timeout: options.patience }),
    {
      concurrency: options.concurrency,
      discard: true
    }
  )

/**
 * One input of `ItemRows`: an item's event, the organization it is keyed by, the item it came from, and its place.
 *
 * @category models
 */
export type ItemRowsInput = Projection.InputOf<typeof ItemRows>

/**
 * What one input writes: the event read as it says, with the item from its source and the place from the envelope, and
 * when a created item was created, which the Items page shows and sorts by: the date its create carries, or else the
 * commit's time from the envelope.
 *
 * @category converting
 */
export const writeOf = (input: ItemRowsInput): ItemRowWrite => {
  const item = input.source.id
  const place = WritePlace.make({ stream: input.envelope.stream, seq: input.envelope.seq })
  return ItemEvent.match(input.event, {
    ItemCreated: (e) =>
      ItemRowWrite.cases.Created.make({
        place,
        row: ItemRow.make({
          item,
          organizationId: e.organizationId,
          createdBy: e.createdBy,
          aisle: e.aisle,
          importId: e.importId,
          confirm: e.confirm,
          row: e.row,
          part: e.part,
          fields: e.fields,
          version: e.version
        }),
        at: createdAt(e.createdOn, input.envelope.at)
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
        }),
        at: input.envelope.at
      }),
    ItemRestored: (e) =>
      ItemRowWrite.cases.Restored.make({ place, item, importId: e.importId, fields: e.fields, version: e.version }),
    ItemRemoved: () => ItemRowWrite.cases.Removed.make({ place, item }),
    ItemEdited: (e) =>
      ItemRowWrite.cases.Edited.make({
        place,
        item,
        fields: e.fields,
        aisle: e.aisle,
        version: e.version,
        by: e.by,
        at: input.envelope.at,
        audit: e.audit
      })
  })
}

/**
 * `ItemRows` on the store `ItemRowStore` gives: each batch, up to 100 of one organization's inputs in order, is handed
 * to the store as one write under that organization.
 *
 * **Details**
 *
 * Version 3: a row now holds when its item was created and how many times it has changed since (its revision), which
 * the Items page's queries read. The migration that added them emptied the store's rows, its copies and this
 * projection's markers together, so the run over the whole history writes every row again with both. Who changed an
 * item last, and when, was added at the same version: its migration filled the stored rows and copies in place from
 * the items they mirror, so no history is run again. Version 2 keyed
 * the rows by the organization, version 1 by the item. Raise it again when what a row holds changes, after a migration
 * has emptied the store's rows and this projection's markers together: a replay over kept markers writes nothing.
 *
 * @category layers
 */
export const ItemRowsLive = ItemRows.toLayer(
  Effect.gen(function* () {
    const store = yield* ItemRowStore
    const write = Effect.fn("ItemRows.write")(function* (
      batch: ReadonlyArray<ItemRowsInput>
    ): Effect.fn.Return<void, StorageUnavailable> {
      // One batch is one key's: its inputs are all of one organization.
      const first = A.head(batch)
      if (O.isNone(first)) return
      yield* store.write(A.map(batch, writeOf), first.value.key)
    }, storageInBackground)
    // Organization departure sweeps the rows and markers together after every model has settled.
    return { write, rewrite: () => Effect.void }
  }),
  { version: 3, batch: { size: 100 } }
)
