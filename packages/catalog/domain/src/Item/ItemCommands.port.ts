/**
 * How the endpoint that edits an item tells the catalog's model of the edit, once D1 holds it. The site's Worker gives
 * it; a server run without a model gives none, and the endpoint then writes only what it writes today. The one thing
 * not to break: it never fails the request. The `item` table is the record the Items page reads, so what the model
 * refuses, or a model that cannot be reached, is logged and loses nothing the person saved.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { Member } from "@inventory/kernel/Member"

import { $I } from "../internal/identity.ts"

/**
 * The item's commands as its endpoints send them.
 *
 * @category services
 */
export interface ItemCommandsShape {
  /**
   * Sends `EditItem` for an item as D1 holds it after a person's edit: its record, its aisle label, and the edit's
   * own id, made from the item's id and the revision the edit gave it, so the same edit sent again is answered with
   * the first receipt. An item the model has no row of in the actor's organization (stored before the model held
   * items) is passed over.
   */
  readonly edited: (input: { readonly item: StoredItem; readonly actor: Member }) => Effect.Effect<void>
}

/**
 * The site's client of the item's commands in the catalog's model.
 *
 * @category services
 */
export class ItemCommands extends Context.Service<ItemCommands, ItemCommandsShape>()($I.id("ItemCommands")) {}
