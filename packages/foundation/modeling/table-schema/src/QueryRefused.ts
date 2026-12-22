/**
 * Why a table's query was refused: every reason, from the port's checks of the filter, the sort, each total's
 * calculation and each grouping, and from reading each operand as the property's data type.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { GroupingNotAllowed, MetricNotAllowed } from "./AggregationPolicy.ts"
import {
  EmptyCombinator,
  OperandMismatch,
  OperatorNotAllowed,
  PropertyOperator,
  UnknownProperty
} from "./FilterPolicy.ts"
import { NotOrderable, UnknownSortProperty } from "./OrderingPolicy.ts"
import { PropertySelector } from "./Property.ts"
import { ScalarValue } from "./Value.ts"
import { $I } from "./internal/identity.ts"

/**
 * An operand of the right family that the property's data type still cannot read.
 *
 * **Details**
 *
 * Examples include 21.5 for a whole number, "4.5x" for a decimal and a day that never happened.
 * A value in the wrong family produces a different {@link Refusal}, an {@link OperandMismatch}.
 *
 * @see {@link OperandUnreadable.Encoded} for the `OperandUnreadable` record with `property` and `operator`
 * @category models
 */
export class OperandUnreadable extends S.Opaque<OperandUnreadable, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("OperandUnreadable"),
    property: PropertySelector.annotateKey({ description: "Selector of the tested property." }),
    operator: PropertyOperator.annotateKey({ description: "Operator of the offending filter." }),
    operand: ScalarValue.annotateKey({ description: "The operand as it was given." }),
    message: S.String.annotateKey({ description: "What the property's codec said of it." })
  }).pipe(
    $I.annotate("OperandUnreadable", {
      description: "An operand of the right family that the property's data type still cannot read."
    })
  )
) {}

export declare namespace OperandUnreadable {
  /**
   * `OperandUnreadable` on the wire.
   *
   * @see {@link OperandUnreadable} for the schema that checks the `OperandUnreadable` record with `property` and `operator`
   * @category models
   */
  export interface Encoded {
    readonly type: "OperandUnreadable"
    readonly property: PropertySelector.Encoded
    readonly operator: PropertyOperator.Encoded
    readonly operand: ScalarValue.Encoded
    readonly message: string
  }
}

const RefusalKind = LiteralKit([
  "UnknownProperty",
  "OperatorNotAllowed",
  "OperandMismatch",
  "EmptyCombinator",
  "UnknownSortProperty",
  "NotOrderable",
  "OperandUnreadable",
  "MetricNotAllowed",
  "GroupingNotAllowed"
])

/**
 * One reason a query was refused: a policy violation, or an operand its data type cannot read.
 *
 * **Details**
 *
 * One reason a query was refused: a violation of the port's filter, ordering, metrics or groupings policy, or an {@link OperandUnreadable} value. {@link QueryRefused} carries all the reasons.
 *
 * @see {@link Refusal.Encoded} for the input alternatives including `MetricNotAllowed.Encoded` and `GroupingNotAllowed.Encoded`
 * @category models
 */
export const Refusal = RefusalKind.mapMembers(() =>
  Tuple.make(
    UnknownProperty,
    OperatorNotAllowed,
    OperandMismatch,
    EmptyCombinator,
    UnknownSortProperty,
    NotOrderable,
    OperandUnreadable,
    MetricNotAllowed,
    GroupingNotAllowed
  )
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("Refusal", {
    description: "One reason a query was refused: a policy violation, or an operand its data type cannot read."
  })
)

export type Refusal = typeof Refusal.Type

export declare namespace Refusal {
  /**
   * `Refusal` on the wire.
   *
   * @see {@link Refusal} for the schema that distinguishes the cases including `MetricNotAllowed.Encoded` and `GroupingNotAllowed.Encoded`
   * @category models
   */
  export type Encoded =
    | MetricNotAllowed.Encoded
    | GroupingNotAllowed.Encoded
    | UnknownProperty.Encoded
    | OperatorNotAllowed.Encoded
    | OperandMismatch.Encoded
    | EmptyCombinator.Encoded
    | UnknownSortProperty.Encoded
    | NotOrderable.Encoded
    | OperandUnreadable.Encoded
}

/**
 * A table's query that was not run, with every reason.
 *
 * **Details**
 *
 * Each {@link Refusal} explains one problem. The source reports them all.
 *
 * @see {@link QueryRefused.Encoded} for the `_tag` and `reasons` fields
 * @category errors
 */
export class QueryRefused extends S.TaggedError<QueryRefused, { readonly brand: unique symbol }>($I.id("QueryRefused"))(
  "QueryRefused",
  { reasons: S.NonEmptyArray(Refusal) },
  { description: "A table's query that was not run, with every reason." }
) {
  /** Whether a value is a refused query. */
  static readonly is = S.is(this)
}

export declare namespace QueryRefused {
  /**
   * `QueryRefused` on the wire.
   *
   * @see {@link QueryRefused} for the schema that checks the `_tag` and `reasons` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QueryRefused"
    readonly reasons: readonly [Refusal.Encoded, ...ReadonlyArray<Refusal.Encoded>]
  }
}
