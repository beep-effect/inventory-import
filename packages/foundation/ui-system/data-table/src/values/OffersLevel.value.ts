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
 * The offers a property inherits: its value type's, where the kit's entry for its value type (of the same data type)
 * says them (`FromValueType`), else the floor's for its data type (`FromDataType`), which the kit gives by the tag.
 *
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

/**
 * Runtime type of {@link OffersLevel}.
 *
 * @category models
 */
export type OffersLevel = typeof OffersLevel.Type

/**
 * Companion namespace for {@link OffersLevel}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace OffersLevel {
  /**
   * The value type's entry says the offers.
   *
   * @category type-level
   */
  export type FromValueType = Extract<OffersLevel, { readonly _tag: "FromValueType" }>
  /**
   * Encoded forms of {@link FromValueType}.
   *
   * @category type-level
   */
  export namespace FromValueType {
    /**
     * Encoded form of {@link FromValueType}.
     *
     * @category type-level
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
   * @category type-level
   */
  export type FromDataType = Extract<OffersLevel, { readonly _tag: "FromDataType" }>
  /**
   * Encoded forms of {@link FromDataType}.
   *
   * @category type-level
   */
  export namespace FromDataType {
    /**
     * Encoded form of {@link FromDataType}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "FromDataType"
    }
  }
  /**
   * Encoded form of {@link OffersLevel}.
   *
   * @category type-level
   */
  export type Encoded = FromValueType.Encoded | FromDataType.Encoded
}
