/**
 * Where the seed reads the items stored before the catalog's model held items: on D1 the `item` rows whose SKU has no
 * row of `ItemRows` in their organization, of an import the model has no record of. Once the seed has sent them on and
 * `ItemRows` has written them, it reads none.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ItemBeforeTheModel } from "./values/ItemBeforeTheModel.value.ts"
import type { ItemRow } from "./values/ItemRow.value.ts"

/**
 * Reads of the organizations and items the model has no row of, and of the seeded rows the stored records no longer hold.
 *
 * @category services
 */
export interface ItemsBeforeTheModelShape {
  /** The organizations that hold an item the model has no row of, each once. */
  readonly organizations: Effect.Effect<ReadonlyArray<string>, StorageUnavailable>
  /** The organization's items the model has no row of, by SKU. */
  readonly ofOrganization: (
    organizationId: string
  ) => Effect.Effect<ReadonlyArray<ItemBeforeTheModel>, StorageUnavailable>
  /**
   * The model's rows of the items the seed created that the stored records no longer hold: of an import the model
   * has no record of, with no stored item of their SKU in their organization. A take-back whose removal was missed
   * leaves them.
   */
  readonly seededGone: Effect.Effect<ReadonlyArray<ItemRow>, StorageUnavailable>
}

/**
 * The items stored before the catalog's model held items, which the seed sends on.
 *
 * **Details**
 *
 * An item counts as "before the model" while `ItemRows` holds no row of its SKU in its organization and the model has
 * no record of the import that stored it, so an item the seed has created but `ItemRows` has not written yet is read
 * again; the seed's command ids answer it the second time. An item of an import the model holds is its confirm's to
 * create (`CreateItems`), and is never read here, even while that confirm's items are still being written.
 *
 * `seededGone` reads the other way: the rows `ItemRows` holds of an import the model has no record of (the seed's
 * copies) whose SKU no stored item of their organization holds any more, which the seed removes from the model.
 *
 * @category services
 */
export class ItemsBeforeTheModel extends Context.Service<ItemsBeforeTheModel, ItemsBeforeTheModelShape>()(
  $I.id("ItemsBeforeTheModel")
) {}
