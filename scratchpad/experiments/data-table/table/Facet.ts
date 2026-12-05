/**
 * A facet: what a column holds in the rows a query leaves, for a quick filter. Its values with how many rows each would
 * show, and the rows with no value ("Not set"); or, for a range, its lowest and highest value.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { ScalarValue } from "../core/Value/Value.model.ts"
import { $I } from "../internal/identity.ts"

/**
 * A count of rows: a whole number, never below zero.
 *
 * @category models
 */
export const RowCount = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("RowCount", { description: "A count of rows: a whole number, never below zero." })
)

/**
 * Runtime type of {@link RowCount}.
 *
 * @category models
 */
export type RowCount = typeof RowCount.Type
export declare namespace RowCount {
  export type Encoded = number
}

/**
 * How many values a facet lists at most: a whole number from 1.
 *
 * @category models
 */
export const FacetLimit = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("FacetLimit", { description: "How many values a facet lists at most." })
)

/**
 * Runtime type of {@link FacetLimit}.
 *
 * @category models
 */
export type FacetLimit = typeof FacetLimit.Type
export declare namespace FacetLimit {
  export type Encoded = number
}

const property = PropertyApiName.annotateKey({ description: "The property the facet counts." })

/**
 * What a screen asks a source to count for one column: its values (a quick filter's list, at most `limit` of them) or
 * its lowest and highest value (a range).
 *
 * @category models
 */
export const FacetRequest = S.TaggedUnion({
  Values: {
    property,
    limit: FacetLimit.pipe(
      S.annotateKey({ description: "How many values to list at most; 200 when not said." }),
      S.withConstructorDefault(Effect.succeed(200))
    )
  },
  Bounds: { property }
}).pipe($I.annotate("FacetRequest", { description: "What a screen asks a source to count for one column." }))

/**
 * Runtime type of {@link FacetRequest}.
 *
 * @category models
 */
export type FacetRequest = typeof FacetRequest.Type
export declare namespace FacetRequest {
  export type Values = Extract<FacetRequest, { readonly _tag: "Values" }>
  export type Encoded =
    | { readonly _tag: "Values"; readonly property: PropertyApiName.Encoded; readonly limit: FacetLimit.Encoded }
    | { readonly _tag: "Bounds"; readonly property: PropertyApiName.Encoded }
}

/**
 * One value of a facet and how many rows it would show: the same encoded scalar a condition holds, so ticking it
 * writes a condition with no conversion.
 *
 * @category models
 */
export class FacetValue extends S.Opaque<FacetValue, { readonly brand: unique symbol }>()(
  S.Struct({
    value: ScalarValue.annotateKey({ description: "The value, encoded as a condition holds it." }),
    count: RowCount.annotateKey({ description: "How many rows ticking this value would show." })
  }).pipe($I.annotate("FacetValue", { description: "One value of a facet and how many rows it would show." }))
) {}

/**
 * Companion namespace for {@link FacetValue}.
 *
 * @category type-level
 */
export declare namespace FacetValue {
  /**
   * Encoded form of {@link FacetValue}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly value: ScalarValue.Encoded
    readonly count: number
  }
}

/**
 * What a source counted for one column. `Values`: the declared codes (listed even at 0) and the values found, in the
 * order of the words shown, each with its count; `blank` the rows with no value (the "Not set" entry's count); `held`
 * the held rows with no value whatever the query (the entry is offered only when some are); `distinct` how
 * many values were found; `truncated` whether the limit cut the list. A list's facet counts each element, so one row
 * counts under several values. `Bounds`: the lowest and highest value of the column's own (none when every row is
 * blank), and the blank rows.
 *
 * @category models
 */
export const Facet = S.TaggedUnion({
  Values: {
    property,
    values: S.Array(FacetValue).annotateKey({ description: "The values, in the order of the words shown." }),
    blank: RowCount.annotateKey({ description: "How many rows have no value: the 'Not set' entry's count." }),
    held: RowCount.annotateKey({
      description: "How many held rows have no value, whatever the query: the 'Not set' entry is offered when above 0."
    }),
    distinct: RowCount.annotateKey({ description: "How many different values were found." }),
    truncated: S.Boolean.annotateKey({ description: "Whether the limit cut the list short." })
  },
  Bounds: {
    property,
    min: S.Option(ScalarValue).annotateKey({ description: "The lowest value, encoded; none when every row is blank." }),
    max: S.Option(ScalarValue).annotateKey({
      description: "The highest value, encoded; none when every row is blank."
    }),
    blank: RowCount.annotateKey({ description: "How many rows have no value." })
  }
}).pipe($I.annotate("Facet", { description: "What a source counted for one column: its values or its bounds." }))

/**
 * Runtime type of {@link Facet}.
 *
 * @category models
 */
export type Facet = typeof Facet.Type
export declare namespace Facet {
  export type Encoded =
    | {
        readonly _tag: "Values"
        readonly property: PropertyApiName.Encoded
        readonly values: ReadonlyArray<FacetValue.Encoded>
        readonly blank: RowCount.Encoded
        readonly held: RowCount.Encoded
        readonly distinct: RowCount.Encoded
        readonly truncated: boolean
      }
    | {
        readonly _tag: "Bounds"
        readonly property: PropertyApiName.Encoded
        readonly min: O.Option<ScalarValue.Encoded>
        readonly max: O.Option<ScalarValue.Encoded>
        readonly blank: RowCount.Encoded
      }
}

/**
 * What a quick facet has ticked on one property: the values, and whether "Not set" is ticked.
 *
 * @category models
 */
export class FacetChoice extends S.Opaque<FacetChoice, { readonly brand: unique symbol }>()(
  S.Struct({
    values: S.Array(ScalarValue).annotateKey({ description: "The values ticked, encoded as a condition holds them." }),
    blank: S.Boolean.annotateKey({ description: "Whether 'Not set' is ticked." })
  }).pipe($I.annotate("FacetChoice", { description: "What a quick facet has ticked on one property." }))
) {}

/**
 * Companion namespace for {@link FacetChoice}.
 *
 * @category type-level
 */
export declare namespace FacetChoice {
  /**
   * Encoded form of {@link FacetChoice}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly values: ReadonlyArray<ScalarValue.Encoded>
    readonly blank: boolean
  }
}
