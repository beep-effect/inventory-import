/**
 * Where what a take-back of an import would do now is read: by the query `TakeBackPreview` and by the import's view. Read
 * as a namespace named `TakeBackPreviewStore`. The view also reads here which rows' items the import created. It reads what the model's projections wrote: the items and the copies a
 * replace put aside (`ItemRows`), and the confirms with what their take-backs did (`ImportBatches`). The one thing not to
 * break: every number of one answer describes one moment, so on D1 it is one batch.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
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
   * confirms did to them), and the items earlier take-backs kept. None where the model holds no confirm of the import in
   * that organization: the caller says whether that is nothing confirmed or an import confirmed before the model, and
   * decides who may ask before it reads.
   */
  readonly preview: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Preview an import the model holds no confirm of)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
     * import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
     * import { takeBackPreviewMemory } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     *
     * const program = Effect.gen(function* () {
     *   const service: TakeBackPreviewStoreShape = yield* TakeBackPreviewStore
     *   return yield* service.preview(organizationId)("missing-import")
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(takeBackPreviewMemory)))
     *
     * after // => O.none()
     * ```
     */
    (organizationId: OrganizationId): (self: string) => Effect.Effect<O.Option<TakeBackPreviewRead>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Preview an import the model holds no confirm of)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
     * import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
     * import { takeBackPreviewMemory } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     *
     * const program = Effect.gen(function* () {
     *   const service: TakeBackPreviewStoreShape = yield* TakeBackPreviewStore
     *   return yield* service.preview("missing-import", organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(takeBackPreviewMemory)))
     *
     * after // => O.none()
     * ```
     */
    (self: string, organizationId: OrganizationId): Effect.Effect<O.Option<TakeBackPreviewRead>, StorageUnavailable>
  }
  /**
   * The rows of the file whose items the import's confirms created and that are still stored, by row then part (0 when
   * the row is one item), whichever of its confirms created them. Empty also where the model holds no confirm of the
   * import, which `preview` tells apart.
   */
  readonly created: (asked: {
    readonly importId: string
    readonly organizationId: OrganizationId
  }) => Effect.Effect<ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>, StorageUnavailable>
}

/**
 * Where what a take-back would do now is read.
 *
 * **Gotchas**
 *
 * A store that cannot be reached fails `StorageUnavailable`; stored rows it cannot decode are a defect.
 *
 * @category services
 */
export class TakeBackPreviewStore extends Context.Service<TakeBackPreviewStore, TakeBackPreviewStoreShape>()(
  $I.id("TakeBackPreviewStore")
) {}
