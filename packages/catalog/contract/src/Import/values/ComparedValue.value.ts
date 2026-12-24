/**
 * One side of a stored-item comparison, before its field's value is written for the reader.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Count } from "../../Item/values/Count.value.ts"
import { UnitCost } from "../../Item/values/UnitCost.value.ts"
import { $I } from "../../internal/identity.ts"
import { CaseText, storedText } from "./CellExcerpt.value.ts"

/**
 * One value a review compares between the stored item and the file
 *
 * @see {@link ComparedValue.Encoded} for the input alternatives including `Empty.Encoded` and `Yes.Encoded`
 * @category models
 */
export const ComparedValue = S.TaggedUnion({
  Empty: {},
  Yes: {},
  No: {},
  Text: { text: CaseText.annotateKey({ description: "The value as text, before the reason quotes it" }) },
  Quantity: {
    count: Count.annotateKey({ description: "How many items this value counts" }),
    unit: S.String.annotateKey({ description: "The unit paired with this side's count" })
  },
  Dollars: { amount: UnitCost.annotateKey({ description: "The exact amount in US dollars" }) }
}).pipe(
  $I.annotate("ComparedValue", {
    description: "One value a review compares between the stored item and the file"
  })
)
export type ComparedValue = typeof ComparedValue.Type
export declare namespace ComparedValue {
  /**
   * Narrows `ComparedValue` to records whose `_tag` is `"Empty"`.
   *
   * @category models
   */
  export type Empty = Extract<ComparedValue, { readonly _tag: "Empty" }>
  /**
   * The wire representation of the `Empty` case of `ComparedValue` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Empty {
    /**
     * The `Empty` case of `ComparedValue` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Empty" }
  }
  /**
   * Narrows `ComparedValue` to records whose `_tag` is `"Yes"`.
   *
   * @category models
   */
  export type Yes = Extract<ComparedValue, { readonly _tag: "Yes" }>
  /**
   * The wire representation of the `Yes` case of `ComparedValue` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Yes {
    /**
     * The `Yes` case of `ComparedValue` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Yes" }
  }
  /**
   * Narrows `ComparedValue` to records whose `_tag` is `"No"`.
   *
   * @category models
   */
  export type No = Extract<ComparedValue, { readonly _tag: "No" }>
  /**
   * The wire representation of the `No` case of `ComparedValue` is available as `Encoded`.
   *
   * @category models
   */
  export namespace No {
    /**
     * The `No` case of `ComparedValue` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "No" }
  }
  /**
   * Narrows `ComparedValue` to records whose `_tag` is `"Text"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type Text = Extract<ComparedValue, { readonly _tag: "Text" }>
  /**
   * The wire representation of the `Text` case of `ComparedValue` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Text {
    /**
     * The `Text` case of `ComparedValue` in its serialized form, with `text`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Text"; readonly text: CaseText.Encoded }
  }
  /**
   * Narrows `ComparedValue` to records whose `_tag` is `"Quantity"`.
   *
   * @category models
   */
  export type Quantity = Extract<ComparedValue, { readonly _tag: "Quantity" }>
  /**
   * The wire representation of the `Quantity` case of `ComparedValue` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Quantity {
    /**
     * The `Quantity` case of `ComparedValue` in its serialized form, with `count`, `unit`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Quantity"; readonly count: Count.Encoded; readonly unit: string }
  }
  /**
   * Narrows `ComparedValue` to records whose `_tag` is `"Dollars"`. Read the decoded payload from `amount`.
   *
   * @category models
   */
  export type Dollars = Extract<ComparedValue, { readonly _tag: "Dollars" }>
  /**
   * The wire representation of the `Dollars` case of `ComparedValue` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Dollars {
    /**
     * The `Dollars` case of `ComparedValue` in its serialized form, with `amount`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Dollars"; readonly amount: UnitCost.Encoded }
  }
  /**
   * The encoded form accepted by the `ComparedValue` schema.
   *
   * @see {@link ComparedValue} for the schema that distinguishes the cases including `Empty.Encoded` and `Yes.Encoded`
   * @category models
   */
  export type Encoded = Empty.Encoded | Yes.Encoded | No.Encoded | Text.Encoded | Quantity.Encoded | Dollars.Encoded
}

/**
 * Keep the evidence shown for a compared cell when recording its outcome.
 *
 * @category converting
 */
export const recordedComparison = (value: ComparedValue): ComparedValue =>
  ComparedValue.guards.Text(value) ? ComparedValue.cases.Text.make({ text: storedText(value.text) }) : value
