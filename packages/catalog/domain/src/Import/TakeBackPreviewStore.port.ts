/**
 * Where `TakeBackPreview` reads what a take-back of an import would do now. Read as a namespace named
 * `TakeBackPreviewStore`. Until move 4 it reads today's tables, as `ImportStore.takeBackState` and
 * `ImportStore.takeBackCounts` do, with the same statements: `item` (which an edit on today's Items page writes; the
 * `Item` aggregate and `ItemRows`' `itemRow` do not see that edit yet), `importReplaced`, and `importBatch` for the
 * confirms in force. The one thing not to break: every number of one answer describes one moment, so on D1 it is one
 * batch.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"

/**
 * What `TakeBackPreviewStore` does.
 *
 * @category services
 */
export interface TakeBackPreviewStoreShape {
  /**
   * What a take-back of every confirm of the import still in force would do now, in the organization named: the items
   * it removes and puts back, the changed items it keeps (20 by name, all counted, and counted apart by what the
   * confirms did to them), and the items earlier take-backs kept. An import of another organization reads as one with
   * nothing confirmed: the query's handler decides who may ask before it reads.
   */
  readonly preview: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Set up a later call)
     *
     * ```ts
     * import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
     *
     * const request = (service: TakeBackPreviewStoreShape, self: Parameters<TakeBackPreviewStoreShape["preview"]>[0], organizationId: Parameters<TakeBackPreviewStoreShape["preview"]>[1]) => service.preview(organizationId)(self)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (organizationId: OrganizationId): (self: string) => Effect.Effect<TakeBackPreviewRead, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Pass the input first)
     *
     * ```ts
     * import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
     *
     * const request = (service: TakeBackPreviewStoreShape, self: Parameters<TakeBackPreviewStoreShape["preview"]>[0], organizationId: Parameters<TakeBackPreviewStoreShape["preview"]>[1]) => service.preview(self, organizationId)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<TakeBackPreviewRead, StorageUnavailable>
  }
}

/**
 * Where what a take-back would do now is read.
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot read dies, as `ImportStore`'s reads do.
 *
 * @category services
 */
export class TakeBackPreviewStore extends Context.Service<TakeBackPreviewStore, TakeBackPreviewStoreShape>()(
  "@inventory/catalog-domain/Import/TakeBackPreviewStore.port/TakeBackPreviewStore"
) {}
