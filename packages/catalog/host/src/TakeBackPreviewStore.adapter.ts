/**
 * Previews a take-back from the same six statements that read its state and counts for `ImportStore`.
 * A single D1 batch gives all six the same snapshot. An item counts as changed when its revision exceeds
 * the revision the import wrote. The current confirmations come from `importBatch`.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"

import { importStoreKit } from "./internal/importKit.ts"
import { readsOf } from "./internal/importReads.ts"
import { takeBackOf } from "./internal/importTakeBack.ts"

/**
 * `TakeBackPreviewStore` on D1, over the same parts `ImportStoreD1` is built of.
 *
 * @category layers
 */
export const TakeBackPreviewStoreD1: Layer.Layer<TakeBackPreviewStore, never, D1Client.D1Client | D1> = Layer.effect(
  TakeBackPreviewStore,
  Effect.gen(function* () {
    const kit = yield* importStoreKit
    const takeBacks = yield* takeBackOf({ ...kit, ...readsOf(kit) })
    const preview: TakeBackPreviewStoreShape["preview"] = takeBacks.preview
    return TakeBackPreviewStore.of({ preview })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provide(Drizzle.layer))
