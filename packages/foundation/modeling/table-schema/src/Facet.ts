/**
 * A facet: what a column holds in the rows a query leaves, for a quick filter. Its values with how many rows each would
 * show, and the rows with no value ("Not set"); or, for a range, its lowest and highest value.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { PropertyApiName } from "./Identifier.ts"
import { ScalarValue } from "./Value.ts"
import { $I } from "./internal/identity.ts"

/**
 * A count of rows: a whole number, never below zero.
 *
 * @see {@link RowCount.Encoded} for the row count supplied as a number
 * @category models
 */
export const RowCount = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("RowCount", { description: "A count of rows: a whole number, never below zero." })
)

export type RowCount = typeof RowCount.Type

export declare namespace RowCount {
  /**
   * `RowCount` on the wire.
   *
   * @see {@link RowCount} for the schema that checks the row count supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * How many values a facet lists at most.
 *
 * **Details**
 *
 * A whole number from 1.
 *
 * @see {@link FacetLimit.Encoded} for the facet limit supplied as a number
 * @category models
 */
export const FacetLimit = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("FacetLimit", { description: "How many values a facet lists at most." })
)

export type FacetLimit = typeof FacetLimit.Type

export declare namespace FacetLimit {
  /**
   * `FacetLimit` on the wire.
   *
   * @see {@link FacetLimit} for the schema that checks the facet limit supplied as a number
   * @category models
   */
  export type Encoded = number
}

const property = PropertyApiName.annotateKey({ description: "The property the facet counts." })

/**
 * What a screen asks a source to count for one column.
 *
 * **Details**
 *
 * The resulting {@link Facet} lists values for a quick filter, up to the {@link FacetLimit}, or gives the lowest and highest values for a range.
 *
 * @see {@link FacetRequest.Encoded} for the input alternatives `Values.Encoded` and `Bounds.Encoded`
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

export type FacetRequest = typeof FacetRequest.Type

export declare namespace FacetRequest {
  /**
   * A request for a column's values and their counts.
   *
   * @category models
   */
  export type Values = Extract<FacetRequest, { readonly _tag: "Values" }>

  /**
   * The `Values` case of `FacetRequest` on the wire. See `Encoded`.
   *
   * @category models
   */
  export namespace Values {
    /**
     * `FacetRequest.Values` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Values"
      readonly property: string
      readonly limit: number
    }
  }

  /**
   * A request for a column's lowest and highest value.
   *
   * @category models
   */
  export type Bounds = Extract<FacetRequest, { readonly _tag: "Bounds" }>

  /**
   * The `Bounds` case of `FacetRequest` on the wire. See `Encoded`.
   *
   * @category models
   */
  export namespace Bounds {
    /**
     * `FacetRequest.Bounds` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Bounds"
      readonly property: string
    }
  }

  /**
   * `FacetRequest` on the wire.
   *
   * @see {@link FacetRequest} for the schema that distinguishes the cases `Values.Encoded` and `Bounds.Encoded`
   * @category models
   */
  export type Encoded = Values.Encoded | Bounds.Encoded
}

/**
 * One value of a facet and how many rows it would show.
 *
 * **Details**
 *
 * The same encoded {@link ScalarValue} a condition holds, so ticking it writes a condition with no conversion.
 *
 * @see {@link FacetValue.Encoded} for the `value` and `count` fields
 * @category models
 */
export class FacetValue extends S.Opaque<FacetValue, { readonly brand: unique symbol }>()(
  S.Struct({
    value: ScalarValue.annotateKey({ description: "The value, encoded as a condition holds it." }),
    count: RowCount.annotateKey({ description: "How many rows ticking this value would show." })
  }).pipe($I.annotate("FacetValue", { description: "One value of a facet and how many rows it would show." }))
) {}

export declare namespace FacetValue {
  /**
   * `FacetValue` on the wire.
   *
   * @see {@link FacetValue} for the schema that checks the `value` and `count` fields
   * @category models
   */
  export interface Encoded {
    readonly value: ScalarValue.Encoded
    readonly count: number
  }
}

/**
 * What a source counted for one column: its values or its bounds.
 *
 * **Details**
 *
 * What a source counted for one column in response to a {@link FacetRequest}. Each {@link FacetValue} pairs a value with its count. `Values`: the declared codes (listed even at 0) and the values found, in the order of the words shown, each with its count; `blank` the rows with no value (the "Not set" entry's count); `held` the held rows with no value whatever the query (the entry is offered only when some are); `distinct` how many values were found; `truncated` whether the {@link FacetLimit} cut the list. A list's facet counts each element, so one row counts under several values. `Bounds`: the lowest and highest value of the column's own (none when every row is blank), and the blank rows.
 *
 * @see {@link Facet.Encoded} for the input alternatives `Values.Encoded` and `Bounds.Encoded`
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

export type Facet = typeof Facet.Type

export declare namespace Facet {
  /**
   * A column's values, each with its count.
   *
   * @category models
   */
  export type Values = Extract<Facet, { readonly _tag: "Values" }>

  /**
   * The `Values` case of `Facet` on the wire. See `Encoded`.
   *
   * @category models
   */
  export namespace Values {
    /**
     * `Facet.Values` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Values"
      readonly property: string
      readonly values: readonly FacetValue.Encoded[]
      readonly blank: number
      readonly held: number
      readonly distinct: number
      readonly truncated: boolean
    }
  }

  /**
   * A column's lowest and highest value, and its blank rows.
   *
   * @category models
   */
  export type Bounds = Extract<Facet, { readonly _tag: "Bounds" }>

  /**
   * The `Bounds` case of `Facet` on the wire. See `Encoded`.
   *
   * @category models
   */
  export namespace Bounds {
    /**
     * `Facet.Bounds` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Bounds"
      readonly property: string
      readonly min: O.Option<string | number | boolean>
      readonly max: O.Option<string | number | boolean>
      readonly blank: number
    }
  }

  /**
   * `Facet` on the wire.
   *
   * @see {@link Facet} for the schema that distinguishes the cases `Values.Encoded` and `Bounds.Encoded`
   * @category models
   */
  export type Encoded = Values.Encoded | Bounds.Encoded
}

/**
 * What a quick facet has ticked on one property.
 *
 * **Details**
 *
 * Each selected {@link ScalarValue} uses the same encoding as a condition. A separate flag records whether "Not set" is ticked.
 *
 * @see {@link FacetChoice.Encoded} for the `values` and `blank` fields
 * @category models
 */
export class FacetChoice extends S.Opaque<FacetChoice, { readonly brand: unique symbol }>()(
  S.Struct({
    values: S.Array(ScalarValue).annotateKey({ description: "The values ticked, encoded as a condition holds them." }),
    blank: S.Boolean.annotateKey({ description: "Whether 'Not set' is ticked." })
  }).pipe($I.annotate("FacetChoice", { description: "What a quick facet has ticked on one property." }))
) {}

export declare namespace FacetChoice {
  /**
   * `FacetChoice` on the wire.
   *
   * @see {@link FacetChoice} for the schema that checks the `values` and `blank` fields
   * @category models
   */
  export interface Encoded {
    readonly values: ReadonlyArray<ScalarValue.Encoded>
    readonly blank: boolean
  }
}
