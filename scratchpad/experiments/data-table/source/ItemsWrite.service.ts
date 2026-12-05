import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { itemsTable } from "../DataTable.data.tsx"
import { $I } from "../internal/identity.ts"
import type { TableWrite } from "@inventory/data-table/values/SaveRefused.value"
import { heldItemsWrite } from "./HeldItems.write.ts"
import type { ItemRow } from "./ItemsSource.service.ts"

/**
 * The items table's write side: a second service beside its source, never a further method on it. A screen that is
 * not given it reads only (`Effect.serviceOption`), so who may edit is decided by whoever provides it.
 */
export class ItemsWrite extends Context.Service<ItemsWrite, TableWrite<ItemRow>>()($I.id("ItemsWrite")) {}

/** The items table's write side over the held items: their one writer. */
export const itemsWriteLayer = Layer.effect(
  ItemsWrite,
  itemsTable.pipe(
    Effect.fromResult,
    Effect.flatMap(heldItemsWrite),
    Effect.map(({ write }) => write)
  )
)
