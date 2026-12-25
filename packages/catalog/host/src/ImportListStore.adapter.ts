/**
 * Lists the confirmed imports and the values imports wrote from today's tables: the statement `ImportStore`'s
 * `listPast` runs, `importDraft` joined to its last `importBatch` with the items counted from `item`, and at most
 * 5,000 rows of `importChange` joined to its draft and its confirm, newest first.
 *
 * An import those tables hold no confirm of is read from the catalog model's `importBatchRow` and `importChangeRow` in
 * the same statements (`internal/modelAlone.ts`).
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import type { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import type { ImportListStoreShape } from "@inventory/catalog-domain/Import/ImportListStore.port"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { importStoreKit } from "./internal/importKit.ts"
import { listsOf } from "./internal/importLists.ts"
import { readsOf } from "./internal/importReads.ts"
import { storageRefused } from "./internal/storage.ts"

/**
 * `ImportListStore` on D1, over the same parts `ImportStoreD1` is built of.
 *
 * @category layers
 */
export const ImportListStoreD1: Layer.Layer<ImportListStore, never, D1Client.D1Client | D1> = Layer.effect(
  ImportListStore,
  Effect.gen(function* () {
    const kit = yield* importStoreKit
    const reads = readsOf(kit)
    const lists = yield* listsOf({ ...kit, ...reads })
    const past: ImportListStoreShape["past"] = lists.listPast
    const changes: ImportListStoreShape["changes"] = Effect.fn("ImportLists.changes")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<ChangeRecord>, StorageUnavailable> {
      return yield* reads
        .findChanges(organizationId)
        .pipe(storageRefused({ step: "ImportLists.changes", during: "Read" }))
    })
    return ImportListStore.of({ past, changes })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provide(Drizzle.layer))
