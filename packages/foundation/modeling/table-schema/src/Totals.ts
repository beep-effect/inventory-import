/**
 * The totals row as data: which calculation a person chose under a column, what a source is asked to work out (the
 * chosen calculations and, when switched on, how many rows hold a value in each column), and what comes back, each
 * result a number held exactly, a count, "Not set", "Mixed units" or a refusal with why.
 *
 * @packageDocumentation
 */

import type * as BigDecimal from "effect/BigDecimal"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { CalendarDay } from "@beep/schema/LocalDate"

import { AggregationKind } from "./Aggregation.ts"
import { PropertyTypeKind } from "./DataTypeValues.ts"
import { RowCount } from "./Facet.ts"
import { GroupLevel, GroupedValue } from "./Group.ts"
import { PropertyApiName } from "./Identifier.ts"
import { RecursiveArraySizeHint } from "./RecursionHint.ts"
import { $I } from "./internal/identity.ts"

/**
 * A calculation of the totals row: one of the port's metrics, or the median.
 *
 * **Details**
 *
 * A calculation of the totals row: the port's metrics as they are (`Count`, `Sum`, `Avg`, `Min`, `Max`, `ExactDistinct`, `Filled`), the percentile taken only as the median (`Median`). Read from the port's {@link AggregationKind} list, so a metric added there is one here.
 *
 * @see {@link Calculation.Encoded} for the input alternatives including `"Count"` and `"Sum"`
 * @category models
 */
export const Calculation = LiteralKit([...AggregationKind.omit(["Percentile"]).literals, "Median"] as const).pipe(
  $I.annotate("Calculation", {
    description: "A calculation of the totals row: one of the port's metrics, or the median."
  })
)

export type Calculation = typeof Calculation.Type

export declare namespace Calculation {
  /**
   * `Calculation` on the wire.
   *
   * @see {@link Calculation} for the schema that distinguishes the cases including `"Count"` and `"Sum"`
   * @category models
   */
  export type Encoded = "Count" | "Sum" | "Avg" | "Min" | "Max" | "ExactDistinct" | "Filled" | "Median"
}

/**
 * The value a calculation gives, held exactly.
 *
 * **Details**
 *
 * A {@link TotalValue} holds a scalar according to its {@link PropertyTypeKind}. A safe integer or float uses a number, a long uses a bigint and a decimal keeps its digits. Days and instants retain their own representations.
 *
 * @see {@link TotalScalar.Encoded} for the input alternatives including `string` and `number`
 * @category models
 */
export const TotalScalar = S.Union([S.Finite, S.BigInt, S.BigDecimal, CalendarDay, S.DateTimeUtc]).pipe(
  $I.annotate("TotalScalar", { description: "The value a calculation gives, held exactly." })
)

export type TotalScalar = typeof TotalScalar.Type

export declare namespace TotalScalar {
  /**
   * `TotalScalar` on the wire.
   *
   * @see {@link TotalScalar} for the schema that distinguishes the cases including `string` and `number`
   * @category models
   */
  export type Encoded = string | number | bigint | BigDecimal.BigDecimal | DateTime.Utc
}

const counted = RowCount.annotateKey({ description: "How many." })

/**
 * The result of one calculation over a column's rows.
 *
 * **Details**
 *
 * - `Counted`: a count of rows or of values; `of` the rows it was counted among, said by Filled ("133 of 155").
 * - `Value`: a {@link TotalScalar} drawn according to the {@link PropertyTypeKind} in `as` (a sum of whole numbers is a whole number, an average a
 *   decimal), and the one unit the rows share where the column reads a unit.
 * - `NotSet`: every row was blank: nothing to work out.
 * - `MixedUnits`: the rows with a value hold more than one unit, so no number is shown (decision
 *   a-total-adds-only-like-with-like); `units` the units found, `withoutUnit` whether some row had none.
 * - `OutOfRange`: the result leaves its type's range, above or below, so no number is shown rather than a wrong one.
 * - `NotNumbers`: the values are not numbers the calculation adds (a list), so no number is shown rather than 0.
 *
 * @see {@link TotalValue.Encoded} for the count, scalar and unit fields carried by each kind of total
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
  },
  NotNumbers: {
    calculation: Calculation.annotateKey({ description: "The calculation that found no number to work out." })
  }
}).pipe($I.annotate("TotalValue", { description: "The result of one calculation over a column's rows." }))

export type TotalValue = typeof TotalValue.Type

export declare namespace TotalValue {
  /**
   * The total of a column whose rows carry more than one unit.
   *
   * @category models
   */
  export type MixedUnits = Extract<TotalValue, { readonly _tag: "MixedUnits" }>

  /**
   * `TotalValue` on the wire.
   *
   * @see {@link TotalValue} for the schema that distinguishes a count, a value and a total with mixed units
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "NotSet" }
    | {
        readonly value: string | number | bigint | BigDecimal.BigDecimal | DateTime.Utc
        readonly _tag: "Value"
        readonly as:
          | "String"
          | "Boolean"
          | "Byte"
          | "Short"
          | "Integer"
          | "Long"
          | "Float"
          | "Double"
          | "Decimal"
          | "Date"
          | "Timestamp"
          | "Array"
          | "Struct"
        readonly unit?: string
      }
    | { readonly count: number; readonly _tag: "Counted"; readonly of?: number }
    | { readonly _tag: "MixedUnits"; readonly units: readonly string[]; readonly withoutUnit: boolean }
    | {
        readonly _tag: "OutOfRange"
        readonly calculation: "Count" | "Sum" | "Avg" | "Min" | "Max" | "ExactDistinct" | "Filled" | "Median"
        readonly as:
          | "String"
          | "Boolean"
          | "Byte"
          | "Short"
          | "Integer"
          | "Long"
          | "Float"
          | "Double"
          | "Decimal"
          | "Date"
          | "Timestamp"
          | "Array"
          | "Struct"
      }
    | {
        readonly _tag: "NotNumbers"
        readonly calculation: "Count" | "Sum" | "Avg" | "Min" | "Max" | "ExactDistinct" | "Filled" | "Median"
      }
}

/**
 * One calculation a screen asks a source to work out.
 *
 * **Details**
 *
 * One calculation a screen asks for: the column, the {@link Calculation}, and the sibling whose text is the column's unit (none where its own format reads no unit), by which a total adds only like with like.
 *
 * @see {@link TotalRequest.Encoded} for fields such as `property` and `calculation`
 * @category models
 */
export class TotalRequest extends S.Opaque<TotalRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column worked out." }),
    calculation: Calculation.annotateKey({ description: "The calculation chosen under it." }),
    unit: S.OptionFromOptionalKey(PropertyApiName).pipe(
      S.annotateKey({
        description: "The sibling the column's own format reads its unit from; none when it reads none."
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("TotalRequest", { description: "One calculation a screen asks a source to work out." }))
) {}

export declare namespace TotalRequest {
  /**
   * `TotalRequest` on the wire.
   *
   * @see {@link TotalRequest} for the schema that checks fields such as `property` and `calculation`
   * @category models
   */
  export interface Encoded {
    readonly property: string
    readonly calculation: Calculation.Encoded
    readonly unit?: string
  }
}

/**
 * What a screen asks a source to sum up over a query's rows.
 *
 * **Details**
 *
 * What a screen asks a source to sum up over the rows a query leaves: the chosen calculations (each a {@link TotalRequest}), for which columns to count the rows holding a value (the coverage line, empty when it is off), and the columns to group the rows by (one {@link GroupLevel} per column), outermost first. An empty list requests no groups. The source returns a {@link TableSummary}.
 *
 * @see {@link SummaryRequest.Encoded} for fields such as `totals` and `coverage`
 * @category models
 */
export class SummaryRequest extends S.Opaque<SummaryRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    totals: S.Array(TotalRequest).annotateKey({ description: "The chosen calculations, one a column at most." }),
    coverage: S.Array(PropertyApiName).annotateKey({
      description: "The columns whose rows holding a value are counted; none when the coverage line is off."
    }),
    groupBy: S.Array(GroupLevel).pipe(
      S.annotateKey({ description: "The columns the rows are grouped by, outermost first; none: no groups." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<GroupLevel>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<GroupLevel>>([]))
    )
  }).pipe($I.annotate("SummaryRequest", { description: "What a screen asks a source to sum up over a query's rows." }))
) {}

export declare namespace SummaryRequest {
  /**
   * `SummaryRequest` on the wire.
   *
   * @see {@link SummaryRequest} for the schema that checks fields such as `totals` and `coverage`
   * @category models
   */
  export interface Encoded {
    readonly totals: ReadonlyArray<TotalRequest.Encoded>
    readonly coverage: ReadonlyArray<string>
    readonly groupBy?: ReadonlyArray<GroupLevel.Encoded>
  }
}

/**
 * One column's worked-out calculation.
 *
 * **Details**
 *
 * The {@link Calculation} determines which {@link TotalValue} the column returns.
 *
 * @see {@link ColumnTotal.Encoded} for fields such as `property` and `calculation`
 * @category models
 */
export class ColumnTotal extends S.Opaque<ColumnTotal, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column." }),
    calculation: Calculation.annotateKey({ description: "The calculation worked out." }),
    result: TotalValue.annotateKey({ description: "What it gave." })
  }).pipe($I.annotate("ColumnTotal", { description: "One column's worked-out calculation." }))
) {}

export declare namespace ColumnTotal {
  /**
   * `ColumnTotal` on the wire.
   *
   * @see {@link ColumnTotal} for the schema that checks fields such as `property` and `calculation`
   * @category models
   */
  export interface Encoded {
    readonly property: string
    readonly calculation: "Count" | "Sum" | "Avg" | "Min" | "Max" | "ExactDistinct" | "Filled" | "Median"
    readonly result: TotalValue.Encoded
  }
}

/**
 * How many of a query's rows hold a value in one column.
 *
 * **Details**
 *
 * For each column named for coverage in a {@link SummaryRequest}, the {@link TableSummary} counts the matching rows that hold a value.
 *
 * @see {@link ColumnCoverage.Encoded} for the `property` and `filled` fields
 * @category models
 */
export class ColumnCoverage extends S.Opaque<ColumnCoverage, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column." }),
    filled: RowCount.annotateKey({ description: "How many of the rows hold a value in it." })
  }).pipe($I.annotate("ColumnCoverage", { description: "How many of a query's rows hold a value in one column." }))
) {}

export declare namespace ColumnCoverage {
  /**
   * `ColumnCoverage` on the wire.
   *
   * @see {@link ColumnCoverage} for the schema that checks the `property` and `filled` fields
   * @category models
   */
  export interface Encoded {
    readonly property: string
    readonly filled: number
  }
}

/**
 * One group of rows with its count and subtotals.
 *
 * **Details**
 *
 * One group of rows: the column it groups by, the value its rows hold there (its {@link GroupedValue} key), how many rows it holds, each {@link ColumnTotal} computed over its rows, and inside it either the next level's groups or, at the last level, its rows' keys (the primary key's text) in the order they were held. A class, since the tree refers to itself.
 *
 * @see {@link GroupNode.Encoded} for fields such as `property` and `key`
 * @category models
 */
export class GroupNode extends S.Class<GroupNode, { readonly brand: unique symbol }>($I.id("GroupNode"))(
  {
    property: PropertyApiName.annotateKey({ description: "The column the group groups by." }),
    key: GroupedValue.annotateKey({ description: "The value the group's rows hold in that column, or Not set." }),
    count: RowCount.annotateKey({ description: "How many rows the group holds." }),
    subtotals: S.Array(ColumnTotal).annotateKey({ description: "Each chosen calculation, over the group's rows." }),
    groups: S.Array(S.suspend((): S.Codec<GroupNode, GroupNode.Encoded> => GroupNode))
      .check(RecursiveArraySizeHint)
      .annotateKey({ description: "The next level's groups, in order; none at the last level." }),
    rows: S.Array(S.String).annotateKey({
      description: "At the last level, the keys of the group's rows as held; none above it."
    })
  },
  { description: "One group of rows with its count and subtotals." }
) {}

export declare namespace GroupNode {
  /**
   * `GroupNode` on the wire.
   *
   * @see {@link GroupNode} for the schema that checks fields such as `property` and `key`
   * @category models
   */
  export interface Encoded {
    readonly property: string
    readonly key: GroupedValue.Encoded
    readonly count: number
    readonly subtotals: ReadonlyArray<ColumnTotal.Encoded>
    readonly groups: ReadonlyArray<GroupNode.Encoded>
    readonly rows: ReadonlyArray<string>
  }
}

/**
 * What a source summed up over the rows a query leaves.
 *
 * **Details**
 *
 * The result of a {@link SummaryRequest} includes the row count, each {@link ColumnTotal}, the requested {@link ColumnCoverage} records and one {@link GroupNode} per outer group. Ungrouped rows have no groups.
 *
 * @see {@link TableSummary.Encoded} for fields such as `rows` and `totals`
 * @category models
 */
export class TableSummary extends S.Opaque<TableSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: RowCount.annotateKey({ description: "How many rows the query leaves: the count under the first column." }),
    totals: S.Array(ColumnTotal).annotateKey({ description: "Each chosen calculation, worked out." }),
    coverage: S.Array(ColumnCoverage).annotateKey({ description: "Each column's rows holding a value, when asked." }),
    groups: S.Array(GroupNode).pipe(
      S.annotateKey({ description: "The outermost groups, in order; none when the rows are not grouped." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<GroupNode>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<GroupNode>>([]))
    )
  }).pipe($I.annotate("TableSummary", { description: "What a source summed up over the rows a query leaves." }))
) {}

export declare namespace TableSummary {
  /**
   * `TableSummary` on the wire.
   *
   * @see {@link TableSummary} for the schema that checks fields such as `rows` and `totals`
   * @category models
   */
  export interface Encoded {
    readonly rows: number
    readonly totals: ReadonlyArray<ColumnTotal.Encoded>
    readonly coverage: ReadonlyArray<ColumnCoverage.Encoded>
    readonly groups?: ReadonlyArray<GroupNode.Encoded>
  }
}
