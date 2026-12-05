import * as Context from "effect/Context"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../internal/identity.ts"
import type { FileSample } from "./ScratchItems.query.ts"

/** The decoded Ready items of each file held in memory, by sample and in file order. */
export class SampleItems extends Context.Service<
  SampleItems,
  Readonly<Record<FileSample, ReadonlyArray<StoredItem>>>
>()($I.id("SampleItems")) {}
