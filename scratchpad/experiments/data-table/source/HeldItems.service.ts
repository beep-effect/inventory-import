import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SubscriptionRef from "effect/SubscriptionRef"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../internal/identity.ts"
import { heldSamples, longCopies } from "./LongSample.rules.ts"
import { SampleItems } from "./SampleItems.service.ts"
import type { ItemSample } from "./ScratchItems.query.ts"

/** The store's items, by sample and in the order the query serves them. */
export type HeldSamples = Readonly<Record<ItemSample, ReadonlyArray<StoredItem>>>

/**
 * The samples' items for the visit, the long sample's included, by sample and in the order served: what the query reads
 * on each page and the write service changes. One store; the write service is its only writer, and the harness's
 * meddling its only other.
 */
export class HeldItems extends Context.Service<
  HeldItems,
  SubscriptionRef.SubscriptionRef<HeldSamples>
>()($I.id("HeldItems")) {}

/** The store, holding the files' items as they were read and the long sample made from them. */
export const heldItemsLayer = Layer.effect(
  HeldItems,
  SampleItems.pipe(Effect.service, Effect.flatMap((files) => SubscriptionRef.make(heldSamples(files, longCopies))))
)
