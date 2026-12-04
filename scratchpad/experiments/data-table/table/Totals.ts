/**
 * The totals row as data: which calculation a person chose under a column, what a source is asked to work out (the
 * chosen calculations and, when switched on, how many rows hold a value in each column), and what comes back, each
 * result a number held exactly, a count, "Not set", "Mixed units" or a refusal with why.
 *
 * @packageDocumentation
 */
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { AggregationKind } from "../core/Aggregation/Aggregation.model.ts"
import { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { Day } from "../core/Value/Value.model.ts"
import { $I } from "../internal/identity.ts"
import { RowCount } from "./Facet.ts"

/**
 * A calculation of the totals row: the port's metrics as they are (`Count`, `Sum`, `Avg`, `Min`, `Max`,
 * `ExactDistinct`, `Filled`), the percentile taken only as the median (`Median`). Read from the port's own list, so a
 * metric added there is one here.
 *
 * @category models
 */
export const Calculation = LiteralKit([...AggregationKind.omit(["Percentile"]).literals, "Median"] as const).pipe(
  $I.annotate("Calculation", { description: "A calculation of the totals row: one of the port's metrics, or the median." })
)

/**
 * Runtime type of {@link Calculation}.
 *
 * @category models
 */
export type Calculation = typeof Calculation.Type

/**
 * Companion namespace for {@link Calculation}.
 *
 * @category type-level
 */
export declare namespace Calculation {
  /**
   * Encoded form of {@link Calculation}.
   *
   * @category type-level
   */
  export type Encoded = typeof Calculation.Encoded
}

/**
 * The value a calculation gives, held exactly as the data type it is drawn as holds one: a safe whole number or a
 * float as a number, a long as a bigint, a decimal as its digits, a day, an instant.
 *
 * @category models
 */
export const TotalScalar = S.Union([S.Finite, S.BigInt, S.BigDecimal, Day, S.DateTimeUtc]).pipe(
  $I.annotate("TotalScalar", { description: "The value a calculation gives, held exactly." })
)

/**
 * Runtime type of {@link TotalScalar}.
 *
 * @category models
 */
export type TotalScalar = typeof TotalScalar.Type

const counted = RowCount.annotateKey({ description: "How many." })

/**
 * The result of one calculation over a column's rows.
 *
 * - `Counted`: a count of rows or of values; `of` the rows it was counted among, said by Filled ("133 of 155").
 * - `Value`: the value, drawn as the data type `as` says (a sum of whole numbers is a whole number, an average a
 *   decimal), and the one unit the rows share where the column reads a unit.
 * - `NotSet`: every row was blank: nothing to work out.
 * - `MixedUnits`: the rows with a value hold more than one unit, so no number is shown (decision
 *   a-total-adds-only-like-with-like); `units` the units found, `withoutUnit` whether some row had none.
 * - `OutOfRange`: the result leaves its type's range, so no number is shown rather than a wrong one.
 *
 * @category models
 */
export const TotalValue = S.TaggedUnion({
  Counted: {
    count: counted,
    of: S.OptionFromOptionalKey(RowCount).pipe(
      S.annotateKey({ description: "The rows it was counted among, said beside it; none for a plain count." })
    )
  },
  Value: {
    value: TotalScalar.annotateKey({ description: "The value, exactly." }),
    as: PropertyTypeKind.annotateKey({ description: "The data type the value is drawn as." }),
    unit: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({ description: "The one unit every row with a value holds; none where the column reads no unit." })
    )
  },
  NotSet: {},
  MixedUnits: {
    units: S.Array(S.String).annotateKey({ description: "The units the rows hold, in the order first met." }),
    withoutUnit: S.Boolean.annotateKey({ description: "Whether a row with a value holds no unit." })
  },
  OutOfRange: {
    calculation: Calculation.annotateKey({ description: "The calculation whose result left the range." }),
    as: PropertyTypeKind.annotateKey({ description: "The data type whose range it left." })
  }
}).pipe($I.annotate("TotalValue", { description: "The result of one calculation over a column's rows." }))

/**
 * Runtime type of {@link TotalValue}.
 *
 * @category models
 */
export type TotalValue = typeof TotalValue.Type

/**
 * One calculation a screen asks for: the column, the calculation, and the sibling whose text is the column's unit
 * (none where its own format reads no unit), by which a total adds only like with like.
 *
 * @category models
 */
export class TotalRequest extends S.Opaque<TotalRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column worked out." }),
    calculation: Calculation.annotateKey({ description: "The calculation chosen under it." }),
    unit: S.OptionFromOptionalKey(PropertyApiName).pipe(
      S.annotateKey({ description: "The sibling the column's own format reads its unit from; none when it reads none." }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("TotalRequest", { description: "One calculation a screen asks a source to work out." }))
) {}

/**
 * Companion namespace for {@link TotalRequest}.
 *
 * @category type-level
 */
export declare namespace TotalRequest {
  /**
   * Encoded form of {@link TotalRequest}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: string
    readonly calculation: Calculation.Encoded
    readonly unit?: string
  }
}

/**
 * What a screen asks a source to sum up over the rows a query leaves: the chosen calculations, and for which columns to
 * count the rows holding a value (the coverage line, empty when it is off).
 *
 * @category models
 */
export class SummaryRequest extends S.Opaque<SummaryRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    totals: S.Array(TotalRequest).annotateKey({ description: "The chosen calculations, one a column at most." }),
    coverage: S.Array(PropertyApiName).annotateKey({
      description: "The columns whose rows holding a value are counted; none when the coverage line is off."
    })
  }).pipe($I.annotate("SummaryRequest", { description: "What a screen asks a source to sum up over a query's rows." }))
) {}

/**
 * Companion namespace for {@link SummaryRequest}.
 *
 * @category type-level
 */
export declare namespace SummaryRequest {
  /**
   * Encoded form of {@link SummaryRequest}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly totals: ReadonlyArray<TotalRequest.Encoded>
    readonly coverage: ReadonlyArray<string>
  }
}

/**
 * One column's worked-out calculation.
 *
 * @category models
 */
export class ColumnTotal extends S.Opaque<ColumnTotal, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column." }),
    calculation: Calculation.annotateKey({ description: "The calculation worked out." }),
    result: TotalValue.annotateKey({ description: "What it gave." })
  }).pipe($I.annotate("ColumnTotal", { description: "One column's worked-out calculation." }))
) {}

/**
 * Companion namespace for {@link ColumnTotal}.
 *
 * @category type-level
 */
export declare namespace ColumnTotal {
  /**
   * Encoded form of {@link ColumnTotal}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: string
    readonly calculation: Calculation.Encoded
    readonly result: typeof TotalValue.Encoded
  }
}

/**
 * How many of the rows a query leaves hold a value in one column.
 *
 * @category models
 */
export class ColumnCoverage extends S.Opaque<ColumnCoverage, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column." }),
    filled: RowCount.annotateKey({ description: "How many of the rows hold a value in it." })
  }).pipe($I.annotate("ColumnCoverage", { description: "How many of a query's rows hold a value in one column." }))
) {}

/**
 * Companion namespace for {@link ColumnCoverage}.
 *
 * @category type-level
 */
export declare namespace ColumnCoverage {
  /**
   * Encoded form of {@link ColumnCoverage}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: string
    readonly filled: number
  }
}

/**
 * What a source summed up over the rows a query leaves: how many rows, each chosen calculation, and each column's
 * coverage asked for.
 *
 * @category models
 */
export class TableSummary extends S.Opaque<TableSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: RowCount.annotateKey({ description: "How many rows the query leaves: the count under the first column." }),
    totals: S.Array(ColumnTotal).annotateKey({ description: "Each chosen calculation, worked out." }),
    coverage: S.Array(ColumnCoverage).annotateKey({ description: "Each column's rows holding a value, when asked." })
  }).pipe($I.annotate("TableSummary", { description: "What a source summed up over the rows a query leaves." }))
) {}

/**
 * Companion namespace for {@link TableSummary}.
 *
 * @category type-level
 */
export declare namespace TableSummary {
  /**
   * Encoded form of {@link TableSummary}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly rows: number
    readonly totals: ReadonlyArray<ColumnTotal.Encoded>
    readonly coverage: ReadonlyArray<ColumnCoverage.Encoded>
  }
}
