/**
 * The items an organization has, as its endpoint answers for them: the organization is always the actor's, never one
 * named in the request. An edit is the catalog's model's where the server runs one (`EditItem`, whose rows the Items
 * page reads), and D1's `item` row follows it, with its line in the audit trail.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { ItemChanged, ItemNotFound } from "@inventory/catalog-contract/Catalog.contract"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ImportStore } from "../Import/ImportStore.port.ts"
import { ItemCommands } from "./ItemCommands.port.ts"
import { ItemStore } from "./ItemStore.port.ts"
import { sameAsEdit, sameEditable } from "./StoredItemEdit.rules.ts"
import { EditOutcome } from "./values/EditOutcome.value.ts"

/** What the person is told when the item is not in their organization any more. */
const goneReason = "This item is not in your organization any more: the import that created it was taken back."

/**
 * What the endpoint of the items group does. Only an editor may change an item, and only one of their own
 * organization: the organization is always the actor's, never one named in the request.
 *
 * @category programs
 */
export const itemsEndpoints = Effect.gen(function* () {
  const items = yield* ItemStore
  const imports = yield* ImportStore
  // The catalog's model where the server runs one; without one an edit writes only what D1 holds.
  const commands = yield* Effect.serviceOption(ItemCommands)

  // D1 alone: the item by the id D1 gave it, on the revision the person saw.
  const inD1 = Effect.fn("items.editInD1")(function* (input: {
    readonly id: ItemId
    readonly actor: Member
    readonly payload: ItemEdit
  }): Effect.fn.Return<StoredItem, ItemChanged | ItemNotFound | StorageUnavailable> {
    const done = yield* items.edit(input.id, input.actor, input.payload)
    return yield* EditOutcome.match(done, {
      Edited: ({ item }) => Effect.succeed(item),
      Same: ({ item }) => Effect.succeed(item),
      Changed: ({ item }) =>
        Effect.fail(ItemChanged.make({ reason: `Someone changed ${item.sku} while you were editing it.`, item })),
      Missing: () => Effect.fail(ItemNotFound.make({ reason: goneReason }))
    })
  })

  // D1's `item` row follows an edit the model took, with the line in the audit trail, only while it still holds the
  // item the edit was made on: D1 counts its own revisions, so the row is matched on what it says, and the edit is
  // then written on the revision D1 gave that row, which D1 checks as it writes. A row that already says what the edit
  // says was followed. A row that says something else was changed since (another edit followed first, or an import
  // replaced it), and writing this edit would undo that: it is left to the follow of the change after it. The person's
  // edit stands in the model whatever D1 answers, so a row D1 does not hold, one it holds otherwise, or one it cannot
  // write, is logged and never said.
  const followInD1 = Effect.fn("items.followInD1")(function* (input: {
    readonly actor: Member
    readonly payload: ItemEdit
    readonly before: StoredItem
  }): Effect.fn.Return<void> {
    const { actor, payload, before } = input
    const written = Effect.gen(function* () {
      const stored = yield* imports.storedAmong([skuKey(payload)], actor.organizationId)
      const held = A.head(stored)
      if (O.isNone(held)) return yield* Effect.logWarning("D1 holds no item of an edited SKU: the model's edit stands")
      if (sameAsEdit(held.value, payload)) return
      if (!sameEditable(held.value, before))
        return yield* Effect.logWarning("D1 did not follow an item's edit the model took: the model's edit stands")
      const done = yield* items.edit(
        held.value.id,
        actor,
        ItemEdit.make(Struct.assign(payload, { revision: held.value.revision }))
      )
      if (EditOutcome.isAnyOf(["Changed", "Missing"])(done))
        yield* Effect.logWarning("D1 did not follow an item's edit the model took: the model's edit stands")
    })
    yield* written.pipe(
      Effect.catchTag("StorageUnavailable", () =>
        Effect.logWarning("D1 could not follow an item's edit the model took: the model's edit stands")
      ),
      Effect.annotateLogs("app.step", "items.followInD1")
    )
  })

  // A person's change to one item. The same edit sent twice answers the item and writes nothing the second time.
  const edit = Effect.fn("items.edit")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ItemId }
    readonly payload: ItemEdit
  }): Effect.fn.Return<StoredItem, Forbidden | ItemChanged | ItemNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* requireRole("editor")
    return yield* O.match(commands, {
      onNone: () => inD1({ id: params.id, actor, payload }),
      onSome: (model) =>
        model.edit({ id: params.id, edit: payload, actor }).pipe(
          Effect.tap(({ before }) => followInD1({ actor, payload, before })),
          Effect.map(({ item }) => item)
        )
    })
  })
  return { edit }
})
