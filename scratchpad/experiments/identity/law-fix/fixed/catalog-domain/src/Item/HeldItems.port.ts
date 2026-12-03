/**
 * Where the walk of a take-back reads what an import's confirms wrote and a take-back can still reach: the items they
 * created that are still stored, and the copies their replaces put aside that are not put back. Read as a namespace
 * named `HeldItems`. It reads what `ItemRows` stored (on D1 the `itemRow` and `itemRowCopy` tables, by the import),
 * never the confirm's plan: a plan says what a confirm meant to write, these say what it wrote, and a replace's copy
 * holds the record a take-back puts back, which no plan does.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import type { HeldByImport } from "./values/HeldByImport.value.ts"

/**
 * What `HeldItems` does.
 *
 * @category services
 * @since 0.0.0
 */
export interface HeldItemsShape {
  /** What the import's confirms wrote in the organization that a take-back can still reach. */
  readonly ofImport: (key: {
    readonly organizationId: string
    readonly importId: ImportKey
  }) => Effect.Effect<HeldByImport, StorageUnavailable>
}

/**
 * What an import's confirms wrote that a take-back can still reach, as `ItemRows` stored it.
 *
 * **Details**
 *
 * The rows are read as the last write of `ItemRows` left them, so a reader that must see an item's last event waits
 * for the projection first (`ItemRows.caughtUp`).
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot read dies, and the step that read it runs again (decision 19).
 *
 * @category services
 * @since 0.0.0
 */
export class HeldItems extends Context.Service<HeldItems, HeldItemsShape>()(
  $I.id("HeldItems")
) {}
