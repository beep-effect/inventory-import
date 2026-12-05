/**
 * `TakeBackPreviewStore` on D1: what a take-back of an import would do now, read with the statements `ImportStore`'s
 * `takeBackState` and `takeBackCounts` run (`internal/importTakeBack.ts`), all six in one batch so they describe one
 * moment. Until move 4 it reads today's tables: "changed" is today's `item` at a revision past the one the import gave
 * it, which is what an edit on today's Items page writes, and the confirms in force are today's `importBatch`. The one
 * thing not to break: no statement here is a second definition of one `ImportStoreD1` runs.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as SqlClient from "effect/sql/SqlClient"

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
 * @since 0.0.0
 */
export const TakeBackPreviewStoreD1: Layer.Layer<
  TakeBackPreviewStore,
  never,
  SqlClient.SqlClient | D1Client.D1Client | D1
> = Layer.effect(
  TakeBackPreviewStore,
  Effect.gen(function* () {
    const kit = yield* importStoreKit
    const takeBacks = takeBackOf({ ...kit, ...readsOf(kit) })
    const preview: TakeBackPreviewStoreShape["preview"] = takeBacks.preview
    return TakeBackPreviewStore.of({ preview })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provide(Drizzle.layer))
