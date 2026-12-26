/**
 * `TakeBackPreviewStore` in memory: the twin `TakeBackPreview` runs on in a test. It reads the state the other twins
 * share (`CatalogMemoryRef`, the import store's tables in memory) through the very reads `ImportStoreMemory` answers
 * `takeBackState` and `takeBackCounts` with. That state holds no confirm still being written and no walk in progress, so
 * a test of those runs on D1 or on `takeBackPreviewOf`. The one thing not to break: on a finished confirm the twin
 * answers what the D1 adapter answers, but for an item the same import created and then replaced, or replaced twice. The
 * import store judges each of its rows alone and names such an item as changed, where the adapter follows the walk.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { CatalogMemoryRef } from "../Catalog.memory.ts"
import { memoryConfirms } from "../internal/memoryConfirms.ts"
import { createdRowsOf } from "../internal/memoryState.ts"
import type { TakeBackPreviewStoreShape } from "./TakeBackPreviewStore.port.ts"
import { TakeBackPreviewStore } from "./TakeBackPreviewStore.port.ts"
import type { StoredTakeBackPreview } from "./values/StoredTakeBackPreview.value.ts"
import { CountedPreview, NotConfirmedPreview } from "./values/StoredTakeBackPreview.value.ts"
import { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"

/**
 * `TakeBackPreviewStore` over the twins' shared state.
 *
 * @category layers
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
      ): Effect.fn.Return<StoredTakeBackPreview, StorageUnavailable> {
        const held = yield* Ref.get(ref)
        const confirmed = A.some(
          held.confirms,
          (confirm) => confirm.organizationId === organizationId && confirm.importId === self
        )
        if (!confirmed) return NotConfirmedPreview.make({})
        const state = yield* confirms.takeBackState(self, organizationId)
        const counts = yield* confirms.takeBackCounts(self, organizationId)
        return CountedPreview.make({ preview: TakeBackPreviewRead.fromState({ state, counts }) })
      })
    )
    const created: TakeBackPreviewStoreShape["created"] = Effect.fnUntraced(function* ({
      importId,
      organizationId
    }): Effect.fn.Return<ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>> {
      const held = yield* Ref.get(ref)
      return createdRowsOf(held, organizationId, importId)
    })
    return TakeBackPreviewStore.of({ preview, created })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `TakeBackPreviewStoreMemory` on a state of `CatalogMemoryRef.layer`: what a test that hosts the catalog's model gives
 * for `TakeBackPreviewStore` beside the other twins of its ports. A test that writes the import store's tables through the
 * endpoints and asks the preview gives `TakeBackPreviewStoreMemory` the very state those twins write instead, as
 * `TakeBackPreview.test.ts` does.
 *
 * @category layers
 */
export const takeBackPreviewMemory: Layer.Layer<TakeBackPreviewStore> = TakeBackPreviewStoreMemory.pipe(
  Layer.provide(CatalogMemoryRef.layer)
)
