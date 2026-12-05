import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SubscriptionRef from "effect/SubscriptionRef"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../internal/identity.ts"
import { SampleItems } from "./SampleItems.service.ts"
import type { FileSample } from "./ScratchItems.query.ts"

/**
 * The samples' items for the visit, by file and in file order: what the query reads on each page and the write
 * service changes. One store; the write service is its only writer, and the harness's meddling its only other.
 */
export class HeldItems extends Context.Service<
  HeldItems,
  SubscriptionRef.SubscriptionRef<Readonly<Record<FileSample, ReadonlyArray<StoredItem>>>>
>()($I.id("HeldItems")) {}

/** The store, holding the samples' items as they were read. */
export const heldItemsLayer = Layer.effect(HeldItems, Effect.flatMap(Effect.service(SampleItems), SubscriptionRef.make))
