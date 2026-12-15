/**
 * Where the one-time seed reads the items stored before the catalog's model held items: on D1 the `item` rows whose
 * SKU has no row of `ItemRows` in their organization. Once the seed has sent them on and `ItemRows` has written them,
 * it reads none.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ItemBeforeTheModel } from "./values/ItemBeforeTheModel.value.ts"

/**
 * What `ItemsBeforeTheModel` does.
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
}

/**
 * The items stored before the catalog's model held items, which the seed sends on.
 *
 * **Details**
 *
 * An item counts as "before the model" while `ItemRows` holds no row of its SKU in its organization, so an item the
 * seed has created but `ItemRows` has not written yet is read again; the seed's command ids answer it the second time.
 *
 * @category services
 */
export class ItemsBeforeTheModel extends Context.Service<ItemsBeforeTheModel, ItemsBeforeTheModelShape>()(
  $I.id("ItemsBeforeTheModel")
) {}
