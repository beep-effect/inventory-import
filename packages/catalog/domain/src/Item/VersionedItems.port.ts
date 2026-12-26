/**
 * Where a confirm reads the items its rows are compared with, each with the version the model's row of it is on. Read
 * as a namespace named `VersionedItems`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { VersionedItem } from "./values/VersionedItem.value.ts"

/**
 * What `VersionedItems` does.
 *
 * @category services
 */
export interface VersionedItemsShape {
  /**
   * The organization's stored items whose SKU key is one of `keys`, each with its version. An item's values and its
   * version are read by one statement; a long list of keys is read in several, an item in one of them.
   */
  readonly among: (asked: {
    readonly organizationId: OrganizationId
    readonly keys: ReadonlyArray<string>
  }) => Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>
}

/**
 * The stored items a confirm compares its rows with, each with its version.
 *
 * **Details**
 *
 * An edit changes the stored item and the model's row in one batch, so it is seen in both halves or in neither. The
 * values are read from the stored item and the version from the model's row, which an import writes at two moments:
 * the press asks about those imports apart (`ConfirmPlanStore.unwritten`).
 *
 * @category services
 */
export class VersionedItems extends Context.Service<VersionedItems, VersionedItemsShape>()($I.id("VersionedItems")) {}
