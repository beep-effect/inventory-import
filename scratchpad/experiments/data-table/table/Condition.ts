/**
 * A filter chip's view of one condition: a property, what the person chose from the column's menu and the values they
 * gave. Conditions are never stored: each is read from the query's filter tree and written back to it
 * (`QueryEdit.rules.ts`).
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { ScalarValue } from "../core/Value/Value.model.ts"
import { $I } from "../internal/identity.ts"

/**
 * What a condition asks of a column, as the filter popup offers it. Each writes one shape of the port's tree.
 *
 * @category models
 */
export const ConditionOperator = LiteralKit([
  "Contains",
  "StartsWith",
  "EndsWith",
  "IsAnyOf",
  "IsNoneOf",
  "Between",
  "AtLeast",
  "AtMost",
  "OnOrAfter",
  "OnOrBefore",
  "DateBetween",
  "Is",
  "Has",
  "IsNotSet",
  "IsSet"
]).pipe(
  $I.annotate("ConditionOperator", {
    description: "What a filter condition asks of a column, as the filter popup offers it."
  })
)

/**
 * Runtime type of {@link ConditionOperator}.
 *
 * @category models
 */
export type ConditionOperator = typeof ConditionOperator.Type

/**
 * Companion namespace for {@link ConditionOperator}.
 *
 * @category type-level
 */
export declare namespace ConditionOperator {
  /**
   * Encoded form of {@link ConditionOperator}.
   *
   * @category type-level
   */
  export type Encoded = typeof ConditionOperator.Encoded
}

/**
 * How the chips of a filter bar join: every one must match, or any one.
 *
 * @category models
 */
export const Join = LiteralKit(["And", "Or"]).pipe(
  $I.annotate("Join", { description: "How the chips of a filter bar join: every one must match, or any one." })
)

/**
 * Runtime type of {@link Join}.
 *
 * @category models
 */
export type Join = typeof Join.Type

/**
 * Companion namespace for {@link Join}.
 *
 * @category type-level
 */
export declare namespace Join {
  /**
   * Encoded form of {@link Join}.
   *
   * @category type-level
   */
  export type Encoded = typeof Join.Encoded
}

/**
 * One condition of the filter bar: a property, an operator and the values it takes (none for "is set", two for "is
 * between", one or more for "is any of", one otherwise).
 *
 * @category models
 */
export class Condition extends S.Opaque<Condition, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The property the condition tests." }),
    operator: ConditionOperator.annotateKey({ description: "What the condition asks of the property." }),
    values: S.Array(ScalarValue).annotateKey({ description: "The values the operator takes, in order." })
  }).pipe(
    $I.annotate("Condition", {
      description: "One condition of the filter bar: a property, an operator and the values it takes."
    })
  )
) {}

/**
 * Companion namespace for {@link Condition}.
 *
 * @category type-level
 */
export declare namespace Condition {
  /**
   * Encoded form of {@link Condition}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: PropertyApiName.Encoded
    readonly operator: ConditionOperator.Encoded
    readonly values: ReadonlyArray<ScalarValue.Encoded>
  }
}
