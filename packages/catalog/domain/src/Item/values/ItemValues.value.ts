/**
 * The part of an item's record the Items page can edit. The aisle is held beside the record.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"

import { $I } from "../../internal/identity.ts"

const editable = ItemEdit.mapFields(Struct.omit(["revision", "sku", "aisleLabel"]))

/**
 * The ten editable record values, with the same checks and normalization as the form's save.
 *
 * @category models
 */
export class ItemValues extends S.Opaque<ItemValues, { readonly brand: unique symbol }>()(
  editable.pipe($I.annotate("ItemValues", { description: "The values a person can change in an item's record" }))
) {
  static readonly equivalence = S.toEquivalence(editable)
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({
      decodeOption: S.decodeOption(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace ItemValues {
  /**
   * The editable record on the wire.
   *
   * @category models
   */
  export interface Encoded extends Omit<ItemEdit.Encoded, "revision" | "sku" | "aisleLabel"> {}
}
