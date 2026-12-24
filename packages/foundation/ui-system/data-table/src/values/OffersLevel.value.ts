/**
 * Which level a property's inherited offers come from: its value type's, or its data type's.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { GroupByKind, PropertyMetricKind } from "@beep/table-schema/Aggregation"
import { FilterInput } from "@beep/table-schema/Offers"

import { $I } from "../internal/identity.ts"

/**
 * Which level a property's inherited offers come from.
 *
 * **Details**
 *
 * The offers a property inherits: its value type's, where the kit's entry for its value type (of the same data type)
 * says them (`FromValueType`), else the floor's for its data type (`FromDataType`), which the kit gives by the tag.
 *
 * @see {@link OffersLevel.Encoded} for the input alternatives `FromValueType.Encoded` and `FromDataType.Encoded`
 * @category models
 */
export const OffersLevel = S.TaggedUnion({
  FromValueType: {
    offers: S.Struct({
      filters: S.Array(FilterInput),
      metrics: S.Array(PropertyMetricKind),
      groupings: S.Array(GroupByKind)
    }).annotateKey({ description: "What the value type's entry offers." })
  },
  FromDataType: {}
}).pipe($I.annotate("OffersLevel", { description: "Which level a property's inherited offers come from." }))

export type OffersLevel = typeof OffersLevel.Type

export declare namespace OffersLevel {
  /**
   * The value type's entry says the offers.
   *
   * @category models
   */
  export type FromValueType = Extract<OffersLevel, { readonly _tag: "FromValueType" }>
  /**
   * Encoded forms of {@link FromValueType}.
   *
   * @category models
   */
  export namespace FromValueType {
    /**
     * Encoded form of {@link FromValueType}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "FromValueType"
      readonly offers: {
        readonly filters: ReadonlyArray<FilterInput.Encoded>
        readonly metrics: ReadonlyArray<PropertyMetricKind.Encoded>
        readonly groupings: ReadonlyArray<GroupByKind.Encoded>
      }
    }
  }
  /**
   * The floor's offers for the data type.
   *
   * @category models
   */
  export type FromDataType = Extract<OffersLevel, { readonly _tag: "FromDataType" }>
  /**
   * Encoded forms of {@link FromDataType}.
   *
   * @category models
   */
  export namespace FromDataType {
    /**
     * Encoded form of {@link FromDataType}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "FromDataType"
    }
  }
  /**
   * Encoded form of {@link OffersLevel}.
   *
   * @see {@link OffersLevel} for the schema that distinguishes the cases `FromValueType.Encoded` and `FromDataType.Encoded`
   * @category models
   */
  export type Encoded = FromValueType.Encoded | FromDataType.Encoded
}
