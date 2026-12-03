/**
 * `TakeBackPreviewStore` in memory: the twin `TakeBackPreview` runs on in a test. It reads the state the other twins
 * share (`CatalogMemoryRef`, today's tables in memory) through the very reads `ImportStoreMemory` answers
 * `takeBackState` and `takeBackCounts` with, so the twin has no second definition of what a take-back would do. The
 * one thing not to break: the twin answers what the D1 adapter answers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { CatalogMemoryRef } from "../Catalog.memory.ts"
import { memoryConfirms } from "../internal/memoryConfirms.ts"
import type { TakeBackPreviewStoreShape } from "./TakeBackPreviewStore.port.ts"
import { TakeBackPreviewStore } from "./TakeBackPreviewStore.port.ts"
import { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"

/**
 * `TakeBackPreviewStore` over the twins' shared state.
 *
 * @category layers
 * @since 0.0.0
 */
export const TakeBackPreviewStoreMemory: Layer.Layer<TakeBackPreviewStore, never, CatalogMemoryRef> = Layer.effect(
  TakeBackPreviewStore,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const random = yield* SecureRandom.SecureRandom
    const confirms = memoryConfirms({ ref, random })
    const preview: TakeBackPreviewStoreShape["preview"] = dual(
      2,
      Effect.fnUntraced(function* (
        self: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<TakeBackPreviewRead, StorageUnavailable> {
        const state = yield* confirms.takeBackState(self, organizationId)
        const counts = yield* confirms.takeBackCounts(self, organizationId)
        return TakeBackPreviewRead.fromState({ state, counts })
      })
    )
    return TakeBackPreviewStore.of({ preview })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `TakeBackPreviewStoreMemory` on a state of `CatalogMemoryRef.layer`: what a test that hosts the catalog's model gives
 * for `TakeBackPreviewStore` beside the other twins of its ports. A test that writes today's tables through the
 * endpoints and asks the preview gives `TakeBackPreviewStoreMemory` the very state those twins write instead, as
 * `TakeBackPreview.test.ts` does.
 *
 * @category layers
 * @since 0.0.0
 */
export const takeBackPreviewMemory: Layer.Layer<TakeBackPreviewStore> = TakeBackPreviewStoreMemory.pipe(
  Layer.provide(CatalogMemoryRef.layer)
)
