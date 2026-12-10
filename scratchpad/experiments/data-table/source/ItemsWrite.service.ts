/**
 * The items table's write side, a service of its own beside the source: whoever provides it decides who may edit, so
 * a screen not given it must stay read-only.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { TableWrite } from "@inventory/data-table/values/SaveRefused.value"

import { itemsTable } from "../DataTable.data.tsx"
import { $I } from "../internal/identity.ts"
import { heldItemsWrite } from "./HeldItems.write.ts"
import type { ItemRow } from "./ItemsSource.service.ts"

/** The operations the Items screen uses to save an edit: the revision a row is at, and the save of one edit. */
export interface ItemsWriteShape {
  readonly revisionOf: TableWrite<ItemRow>["revisionOf"]
  readonly save: TableWrite<ItemRow>["save"]
}

/**
 * The items table's write side: a second service beside its source, never a further method on it. A screen that is
 * not given it reads only (`Effect.serviceOption`), so who may edit is decided by whoever provides it.
 */
export class ItemsWrite extends Context.Service<ItemsWrite, ItemsWriteShape>()($I.id("ItemsWrite")) {}

/** The items table's write side over the held items: their one writer. */
export const itemsWriteLayer = itemsTable.pipe(
  Effect.fromResult,
  Effect.flatMap(heldItemsWrite),
  Effect.map(({ write }) => write),
  Layer.effect(ItemsWrite)
)
