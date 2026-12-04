/**
 * A filter chip's view of one condition: a property, what the person chose from the column's menu and the values they
 * gave. Conditions are never stored: each is read from the query's filter tree and written back to it
 * (`QueryEdit.rules.ts`).
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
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
 * The operators that take no value: "is not set", "is set".
 *
 * @category models
 */
export const NoValueOperator = ConditionOperator.pick(["IsNotSet", "IsSet"]).pipe(
  $I.annotate("NoValueOperator", { description: "A filter condition's operator that takes no value." })
)

/**
 * Runtime type of {@link NoValueOperator}.
 *
 * @category models
 */
export type NoValueOperator = typeof NoValueOperator.Type


/**
 * The operators that take one value.
 *
 * @category models
 */
export const OneValueOperator = ConditionOperator.pick([
  "Contains",
  "StartsWith",
  "EndsWith",
  "AtLeast",
  "AtMost",
  "OnOrAfter",
  "OnOrBefore",
  "Is",
  "Has"
]).pipe($I.annotate("OneValueOperator", { description: "A filter condition's operator that takes one value." }))

/**
 * Runtime type of {@link OneValueOperator}.
 *
 * @category models
 */
export type OneValueOperator = typeof OneValueOperator.Type


/**
 * The operators that take both ends of a range.
 *
 * @category models
 */
export const TwoValueOperator = ConditionOperator.pick(["Between", "DateBetween"]).pipe(
  $I.annotate("TwoValueOperator", { description: "A filter condition's operator that takes both ends of a range." })
)

/**
 * Runtime type of {@link TwoValueOperator}.
 *
 * @category models
 */
export type TwoValueOperator = typeof TwoValueOperator.Type


/**
 * The operators that take one or more values chosen from a list.
 *
 * @category models
 */
export const SeveralValueOperator = ConditionOperator.pick(["IsAnyOf", "IsNoneOf"]).pipe(
  $I.annotate("SeveralValueOperator", {
    description: "A filter condition's operator that takes one or more values chosen from a list."
  })
)

/**
 * Runtime type of {@link SeveralValueOperator}.
 *
 * @category models
 */
export type SeveralValueOperator = typeof SeveralValueOperator.Type

const property = PropertyApiName.annotateKey({ description: "The property the condition tests." })

/**
 * One condition of the filter bar: a property, an operator and exactly the values that operator takes, its case named
 * by how many it takes (none, one, the two ends of a range, or one or more chosen). "is between" with one end, or
 * "is set" with a value, cannot be made.
 *
 * @category models
 */
export const Condition = S.TaggedUnion({
  None: {
    property,
    operator: NoValueOperator.annotateKey({ description: "What the condition asks of the property." })
  },
  One: {
    property,
    operator: OneValueOperator.annotateKey({ description: "What the condition asks of the property." }),
    value: ScalarValue.annotateKey({ description: "The one value the operator takes." })
  },
  Two: {
    property,
    operator: TwoValueOperator.annotateKey({ description: "What the condition asks of the property." }),
    from: ScalarValue.annotateKey({ description: "The range's start, kept." }),
    to: ScalarValue.annotateKey({ description: "The range's end, kept." })
  },
  Several: {
    property,
    operator: SeveralValueOperator.annotateKey({ description: "What the condition asks of the property." }),
    values: S.NonEmptyArray(ScalarValue).annotateKey({ description: "The values chosen, at least one." })
  }
}).pipe(
  $I.annotate("Condition", {
    description: "One condition of the filter bar: a property, an operator and exactly the values it takes."
  })
)

/**
 * Runtime type of {@link Condition}.
 *
 * @category models
 */
export type Condition = typeof Condition.Type

/**
 * The values a condition holds, in order: none, one, the two ends, or the values chosen.
 *
 * @category getters
 */
export const valuesOf: (condition: Condition) => ReadonlyArray<ScalarValue> = Condition.match({
  None: () => A.empty(),
  One: ({ value }) => A.of(value),
  Two: ({ from, to }) => [from, to],
  Several: ({ values }) => values
})
