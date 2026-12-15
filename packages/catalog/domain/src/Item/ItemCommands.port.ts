/**
 * How the endpoint that edits an item sends the edit to the catalog's model, whose rows the Items page reads. The site's
 * Worker gives it; a server run without a model gives none, and the endpoint then writes only what D1 holds. The one
 * thing not to break: an edit is decided on the version of the item the person saw, and the item it answers is the one
 * the Items page reads next, so a second edit made at once is made on the version the first gave.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { ItemChanged, ItemNotFound } from "@inventory/catalog-contract/Catalog.contract"
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { EditTaken } from "./values/EditTaken.value.ts"

/**
 * The item's commands as its endpoints send them.
 *
 * @category services
 */
export interface ItemCommandsShape {
  /**
   * Sends `EditItem` for a person's edit of the item the Items page names by `id`, on the revision they saw, and
   * answers the item as the page reads it once `ItemRows` has written the edit, with the item the edit was made on. The
   * same edit sent again, after it was taken, answers the item for both and records nothing; an edit on another revision that says something else is refused with
   * `ItemChanged` and the item as it is; an id the SKU does not give, or an item the model does not hold, is refused
   * with `ItemNotFound`.
   */
  readonly edit: (input: {
    readonly id: ItemId
    readonly edit: ItemEdit
    readonly actor: Member
  }) => Effect.Effect<EditTaken, ItemChanged | ItemNotFound | StorageUnavailable>
}

/**
 * The site's client of the item's commands in the catalog's model.
 *
 * @category services
 */
export class ItemCommands extends Context.Service<ItemCommands, ItemCommandsShape>()($I.id("ItemCommands")) {}
