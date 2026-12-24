/**
 * Services shared by the confirm and take-back item writers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { ItemPieceWrites } from "@inventory/kernel/OrganizationRecords"

import { ConfirmPlanStore } from "../Confirm/ConfirmPlanStore.port.ts"
import { CatalogueHistory } from "../Import/CatalogueHistory.external.ts"
import { Import } from "../Import/Import.aggregate.ts"
import { Item } from "../Item/Item.aggregate.ts"
import { ItemRows } from "../Item/ItemRows.projection.ts"

/**
 * Read the writers and their progress at layer construction. The host supplies
 * the organization gate and catalogue history independently.
 *
 * @category programs
 */
export const itemSagaServices = Effect.gen(function* () {
  const gate = yield* Effect.serviceOption(ItemPieceWrites)
  const history = yield* Effect.serviceOption(CatalogueHistory)
  const imports = yield* Import
  const items = yield* Item
  const itemRows = yield* ItemRows.Progress
  const plans = yield* ConfirmPlanStore
  return { gate, history, imports, items, itemRows, plans }
})
