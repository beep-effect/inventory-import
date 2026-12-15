/**
 * `ImportListStore` in memory: the twin `PastImports` and `ImportChanges` run on in a test. It reads the state the
 * other twins share (`CatalogMemoryRef`, today's tables in memory) through the very reads `ImportStoreMemory` answers
 * `listPast` and `changes` with, so the twin has no second definition of either list. The one thing not to break: the
 * twin answers what the D1 adapter answers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { CatalogMemoryRef } from "../Catalog.memory.ts"
import { memoryConfirms } from "../internal/memoryConfirms.ts"
import type { ImportListStoreShape } from "./ImportListStore.port.ts"
import { ImportListStore } from "./ImportListStore.port.ts"

/**
 * `ImportListStore` over the twins' shared state.
 *
 * @category layers
 */
export const ImportListStoreMemory: Layer.Layer<ImportListStore, never, CatalogMemoryRef> = Layer.effect(
  ImportListStore,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const random = yield* SecureRandom.SecureRandom
    const confirms = memoryConfirms({ ref, random })
    const past: ImportListStoreShape["past"] = confirms.listPast
    const changes: ImportListStoreShape["changes"] = confirms.changes
    return ImportListStore.of({ past, changes })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `ImportListStoreMemory` on a state of `CatalogMemoryRef.layer`: what a test that hosts the catalog's model gives for
 * `ImportListStore` beside the other twins of its ports. A test that writes today's tables through the endpoints and
 * asks the lists gives `ImportListStoreMemory` the very state those twins write instead, as `ImportLists.api.test.ts`
 * does.
 *
 * @category layers
 */
export const importListsMemory: Layer.Layer<ImportListStore> = ImportListStoreMemory.pipe(
  Layer.provide(CatalogMemoryRef.layer)
)
