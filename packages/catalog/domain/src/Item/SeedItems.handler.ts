/**
 * The one-time seed of the items stored before the catalog's model held items: `CreateItem` for each, as the confirm
 * that stored it would have sent it, so the Items page reads the model alone. It runs where the model's items are
 * sent (the model's Worker), reads what to send from `ItemsBeforeTheModel`, and may run any number of times: each
 * item's commands carry its id, and an item the model holds already is answered `AlreadyThere`. Each run first removes
 * from the model the seed's copies the stored records no longer hold (a take-back whose removal was missed), so the
 * Items page heals within a run; it never removes an item of an import the model holds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Identifier } from "@alchemy.run/domain/Aggregate"

import * as Span from "@beep/observability/Span"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import { stepDefect } from "../internal/stepDefect.ts"
import { Item } from "./Item.aggregate.ts"
import { ItemsBeforeTheModel } from "./ItemsBeforeTheModel.port.ts"
import * as CreateItem from "./commands/CreateItem.command.ts"
import * as EditItem from "./commands/EditItem.command.ts"
import * as RemoveItem from "./commands/RemoveItem.command.ts"
import { CreateVersion } from "./values/CreateVersion.value.ts"
import { CreatedOn } from "./values/CreatedOn.value.ts"
import type { ItemBeforeTheModel } from "./values/ItemBeforeTheModel.value.ts"
import { SeedTotals } from "./values/ItemBeforeTheModel.value.ts"
import { ItemInstanceId } from "./values/ItemInstance.value.ts"
import { ItemRow } from "./values/ItemRow.value.ts"

// Items of one organization sent side by side: each is its own instance, so their sends do not wait on one another.
const sendsAtOnce = 16

type Seeded = { readonly created: boolean; readonly placed: boolean }

const kept: Seeded = { created: false, placed: false }

// One item sent on as the member who confirmed its import, under the version that confirm's create would have given
// it, then given its aisle label: the label is an edit's, and a create carries none.
const seedOne = Effect.fn("SeedItems.item")(function* ({
  organizationId,
  source
}: {
  readonly organizationId: string
  readonly source: ItemBeforeTheModel
}): Effect.fn.Return<Seeded, S.SchemaError, Identifier<typeof Item>> {
  const items = yield* Item
  const { item } = source
  const sku = skuKey(item)
  const version = yield* CreateVersion.encodeUnknownEffect({
    confirm: source.confirm,
    row: source.row,
    part: source.part
  })
  const fields = yield* ItemFields.WriteFromJson.encodeEffect(fieldsOf(item))
  const actor = Actor.make({
    organizationId,
    memberId: source.createdById,
    name: item.createdBy,
    role: "editor",
    agent: O.none()
  })
  const commandId = `seed/${item.id}`
  // An editor in their own organization, with an id made from the item's own: neither rejection can come back, and
  // one id never carries two inputs.
  const created = yield* items
    .send(
      CreateItem.Command.make({
        organizationId,
        sku,
        fields,
        version,
        importId: source.importId,
        confirm: source.confirm,
        row: source.row,
        part: source.part,
        // The date the item was stored on, which the Items page has shown since: the seed keeps it.
        createdOn: CreatedOn.cases.On.make({ at: item.createdAt })
      }),
      { commandId }
    )
    .pipe(
      stepDefect({ step: "SeedItems.item", why: "an editor's create in their own organization was refused" }),
      Effect.provideService(CurrentActor, actor)
    )
  if (!CreateItem.Outcome.is.Created(created.reply.outcome)) return kept
  if (O.isNone(item.aisleLabel) && O.isNone(item.shelfCode)) return { created: true, placed: false }
  const { aisle, shelfCode } = yield* S.decodeEffect(
    S.Struct({ aisle: ItemRow.fields.aisle, shelfCode: ItemRow.fields.shelfCode })
  )(R.getSomes({ aisle: item.aisleLabel, shelfCode: item.shelfCode }))
  const placing = `${commandId}/aisle`
  const placed = yield* items
    .send(
      EditItem.Command.make({
        organizationId,
        sku,
        expect: version,
        fields,
        aisle,
        shelfCode,
        version: placing
      }),
      { commandId: placing }
    )
    .pipe(
      Effect.as(true),
      // Someone edited the item between its create and this: their edit stands.
      Effect.catchTag("ItemChanged", () => Effect.succeed(false)),
      stepDefect({ step: "SeedItems.aisle", why: "an editor's edit of an item they just created was refused" }),
      Effect.provideService(CurrentActor, actor)
    )
  return { created: true, placed }
})

// One item, or nothing when its record no longer reads as an item can be written: it stays where it is, named in the
// log, and the totals do not count it.
const seedOrSkip = Effect.fn("SeedItems.itemOrSkip")(function* (input: {
  readonly organizationId: string
  readonly source: ItemBeforeTheModel
}): Effect.fn.Return<O.Option<Seeded>, never, Identifier<typeof Item>> {
  return yield* seedOne(input).pipe(
    Effect.asSome,
    Effect.catchTag("SchemaError", () =>
      Effect.logWarning("An item stored before the model does not read as an item: it is not seeded").pipe(
        Effect.annotateLogs({ "app.step": "SeedItems.item", "domain.correlation_id": `seed/${input.source.item.id}` }),
        Effect.as(O.none<Seeded>())
      )
    )
  )
})

// One copy the seed made that no stored record holds any more, removed on the version its row holds, as the member
// who confirmed its import. The id names the item and that version, so the same removal sent again is answered with
// its first receipt, and a later copy of the same SKU (a new version) is never answered by it. An item changed since
// is kept: the removal answers `Kept`, and the row stays until its own change is read.
const repairOne = Effect.fn("SeedItems.repair")(function* (
  row: ItemRow
): Effect.fn.Return<boolean, never, Identifier<typeof Item>> {
  const commandId = `seed-repair/${row.item}/${row.version}`
  const instance = ItemInstanceId.decodeUnknownOption(row.item)
  if (O.isNone(instance)) {
    yield* Effect.logWarning("A copy the seed made does not name an item: it is not removed").pipe(
      Effect.annotateLogs({ "app.step": "SeedItems.repair", "domain.correlation_id": commandId })
    )
    return false
  }
  const [organizationId, , sku] = instance.value
  const items = yield* Item
  const actor = Actor.make({
    organizationId,
    memberId: row.createdBy,
    name: "The item seed",
    role: "editor",
    agent: O.none()
  })
  return yield* items
    .send(RemoveItem.Command.make({ organizationId, sku, after: row.version, importId: row.importId }), { commandId })
    .pipe(
      Effect.map((receipt) => RemoveItem.Outcome.is.Removed(receipt.reply.outcome)),
      // An editor in their own organization, on the item's own key: a refusal is logged, and the next run sends again.
      Effect.catch((error) =>
        Effect.logWarning(
          "The item seed could not remove a copy no stored record holds; the next run sends again"
        ).pipe(
          Effect.annotateLogs({
            "app.step": "SeedItems.repair",
            "domain.correlation_id": commandId,
            "error.type": Span.errorType(error)
          }),
          Effect.as(false)
        )
      ),
      Effect.provideService(CurrentActor, actor)
    )
})

/**
 * Removes the seeded items the stored records no longer hold, then sends each item stored before the model on to it, organization by organization, and answers what it did.
 *
 * **Details**
 *
 * The item is created as the member who confirmed its import, with the import, confirm, row and part that import's
 * confirm named and the date it was stored on, under the version that confirm's create would have given it; an item
 * with an aisle label is then
 * edited to hold it. Run again, it reads only the items `ItemRows` has not written yet, and their commands are
 * answered with their first receipts.
 *
 * **Gotchas**
 *
 * The create carries the date the item was stored on, so the Items page keeps showing it; the item's revision starts
 * again at 1, whatever edits it had before.
 *
 * @category programs
 */
export const seedItems = Effect.fn("SeedItems.run")(function* (): Effect.fn.Return<
  SeedTotals,
  StorageUnavailable,
  Identifier<typeof Item> | ItemsBeforeTheModel
> {
  const before = yield* ItemsBeforeTheModel
  const gone = yield* before.seededGone
  const removed = yield* Effect.forEach(gone, repairOne, { concurrency: sendsAtOnce })
  const organizations = yield* before.organizations
  // One organization after another: its items are read only once the one before is sent.
  const seeded = yield* Effect.forEach(
    organizations,
    (organizationId) =>
      Effect.flatMap(before.ofOrganization(organizationId), (sources) =>
        Effect.forEach(sources, (source) => seedOrSkip({ organizationId, source }), { concurrency: sendsAtOnce })
      ),
    { concurrency: 1 }
  )
  const all = A.getSomes(A.flatten(seeded))
  return SeedTotals.make({
    created: A.filter(all, (one) => one.created).length,
    alreadyThere: A.filter(all, (one) => !one.created).length,
    placed: A.filter(all, (one) => one.placed).length,
    removed: A.filter(removed, (one) => one).length
  })
})
