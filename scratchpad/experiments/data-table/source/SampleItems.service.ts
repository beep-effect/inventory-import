import * as Context from "effect/Context"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import type { ItemSample } from "./ScratchItems.query.ts"

/** The decoded Ready items held in memory, by sample and in file order. */
export class SampleItems extends Context.Service<
  SampleItems,
  Readonly<Record<ItemSample, ReadonlyArray<StoredItem>>>
>()("@inventory/scratchpad/experiments/data-table/source/SampleItems.service/SampleItems") {}
