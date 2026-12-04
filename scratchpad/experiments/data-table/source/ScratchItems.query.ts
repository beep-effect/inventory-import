import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../internal/identity.ts"

/** The import samples whose Ready rows the query serves. */
export const ItemSample = LiteralKit(["Messy", "Clean"]).pipe(
  $I.annotate("ItemSample", { description: "The import sample whose Ready items are read" })
)
export type ItemSample = typeof ItemSample.Type
export declare namespace ItemSample {
  export type Encoded = "Messy" | "Clean"
}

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
