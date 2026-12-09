/**
 * The query for sample item rows and their information.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../internal/identity.ts"

/**
 * The samples whose Ready rows the query serves: the two import samples, and the long one that repeats the messy
 * sample to prove a long list (`LongSample.rules.ts`).
 */
export const ItemSample = LiteralKit(["Messy", "Clean", "Long"]).pipe(
  $I.annotate("ItemSample", { description: "The sample whose Ready items are read" })
)
export type ItemSample = typeof ItemSample.Type
export declare namespace ItemSample {
  export type Encoded = "Messy" | "Clean" | "Long"
}

/** The two samples read from the app's files, which the long one is made from. */
export const fileSamples = [ItemSample.Enum.Messy, ItemSample.Enum.Clean] as const

/** A sample read from a file. */
export type FileSample = (typeof fileSamples)[number]

/** A page of reviewed inventory sample rows in file order. */
export class ScratchItems extends Domain.Query(
  "ScratchItems",
  {
    input: { sample: ItemSample },
    success: StoredItem,
    paged: true
  },
  { description: "A page of the selected inventory sample's Ready items in file order" }
) {}
