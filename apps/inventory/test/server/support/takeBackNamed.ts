/**
 * What a take-back would do, as two readers of it are compared: every count, and the changed and kept items by name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Order from "effect/Order"
import * as Struct from "effect/Struct"

import type { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import type { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"

/** The items without their times, by SKU. */
const untimed = (items: ReadonlyArray<ChangedItem>) =>
  pipe(
    A.map(items, ({ sku, name, changedBy }) => ({ sku, name, changedBy })),
    A.sort(Order.mapInput(Order.String, (item: { readonly sku: string }) => item.sku))
  )

/**
 * A take-back state as the import store and the model's rows both give it. The times are left out: the store stamps a
 * change as it writes it and the model stamps the event, so the two can lie a moment apart.
 *
 * @category converting
 */
export const takeBackNamed = (state: Pick<TakeBackState, keyof typeof TakeBackState.fields>) => ({
  ...Struct.pick(state, ["confirms", "removable", "restorable", "changedCount", "keptCount"]),
  changed: untimed(state.changed),
  kept: untimed(state.kept)
})
