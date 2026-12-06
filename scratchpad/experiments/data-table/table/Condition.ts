/**
 * One condition's view of the query: a property, what the person chose from the column's menu and the values they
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

/** Whether a filter's text is empty or contains only whitespace. */
export const isBlankText = S.is(S.String.check(S.isPattern(/^\s*$/u)))

/**
 * What a condition asks of a column: today's comparisons (is, is not, contains, does not contain, the four bounds, is
 * between, has any of, has none of, is empty, is not empty), then the additions (starts with, ends with, and a list's
 * has any, all or none of). Each writes one shape of the port's tree. The words differ by the kind of value
 * (`QueryWords.data.ts`): `Lt` on a day reads "Is before".
 *
 * @category models
 */
export const ConditionOperator = LiteralKit([
  "Is",
  "IsNot",
  "Contains",
  "DoesNotContain",
  "StartsWith",
  "EndsWith",
  "Lt",
  "Lte",
  "Gt",
  "Gte",
  "Between",
  "IsAnyOf",
  "IsNoneOf",
  "HasAnyOf",
  "HasAllOf",
  "HasNoneOf",
  "IsNotSet",
  "IsSet"
]).pipe(
  $I.annotate("ConditionOperator", {
    description: "What a filter condition asks of a column: today's comparisons, then the additions."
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
  export type Encoded =
    | "Is"
    | "IsNot"
    | "Contains"
    | "DoesNotContain"
    | "StartsWith"
    | "EndsWith"
    | "Lt"
    | "Lte"
    | "Gt"
    | "Gte"
    | "Between"
    | "IsAnyOf"
    | "IsNoneOf"
    | "HasAnyOf"
    | "HasAllOf"
    | "HasNoneOf"
    | "IsNotSet"
    | "IsSet"
}

/**
 * The kind of column a condition is on, as today's filter variants name them (text, number, date, select, boolean)
 * and the two kinds today's table does not filter (a list, a group of fields). It picks a column's comparisons and
 * their words: `Lt` reads "Is less than" on a number and "Is before" on a day.
 *
 * @category models
 */
export const ConditionKind = LiteralKit(["Text", "Number", "Date", "Select", "Boolean", "List", "Fields"]).pipe(
  $I.annotate("ConditionKind", { description: "The kind of column a condition is on, for its comparisons and words." })
)

/**
 * Runtime type of {@link ConditionKind}.
 *
 * @category models
 */
export type ConditionKind = typeof ConditionKind.Type

/**
 * Companion namespace for {@link ConditionKind}.
 *
 * @category type-level
 */
export declare namespace ConditionKind {
  /**
   * Encoded form of {@link ConditionKind}.
   *
   * @category type-level
   */
  export type Encoded = "Text" | "Number" | "Date" | "Select" | "Boolean" | "List" | "Fields"
}

/**
 * How the conditions of a query join: every one must match, or any one.
 *
 * @category models
 */
export const Join = LiteralKit(["And", "Or"]).pipe(
  $I.annotate("Join", { description: "How the conditions of a query join: every one must match, or any one." })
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
  export type Encoded = "And" | "Or"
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
export declare namespace NoValueOperator {
  export type Encoded = "IsNotSet" | "IsSet"
}

/**
 * The operators that take one value.
 *
 * @category models
 */
export const OneValueOperator = ConditionOperator.pick([
  "Is",
  "IsNot",
  "Contains",
  "DoesNotContain",
  "StartsWith",
  "EndsWith",
  "Lt",
  "Lte",
  "Gt",
  "Gte"
]).pipe($I.annotate("OneValueOperator", { description: "A filter condition's operator that takes one value." }))

/**
 * Runtime type of {@link OneValueOperator}.
 *
 * @category models
 */
export type OneValueOperator = typeof OneValueOperator.Type
export declare namespace OneValueOperator {
  export type Encoded =
    | "Is"
    | "IsNot"
    | "Contains"
    | "DoesNotContain"
    | "StartsWith"
    | "EndsWith"
    | "Lt"
    | "Lte"
    | "Gt"
    | "Gte"
}

/**
 * The operators that take both ends of a range.
 *
 * @category models
 */
export const TwoValueOperator = ConditionOperator.pick(["Between"]).pipe(
  $I.annotate("TwoValueOperator", { description: "A filter condition's operator that takes both ends of a range." })
)

/**
 * Runtime type of {@link TwoValueOperator}.
 *
 * @category models
 */
export type TwoValueOperator = typeof TwoValueOperator.Type
export declare namespace TwoValueOperator {
  export type Encoded = "Between"
}

/**
 * The operators that take one or more values chosen from a list.
 *
 * @category models
 */
export const SeveralValueOperator = ConditionOperator.pick([
  "IsAnyOf",
  "IsNoneOf",
  "HasAnyOf",
  "HasAllOf",
  "HasNoneOf"
]).pipe(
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
export declare namespace SeveralValueOperator {
  export type Encoded = "IsAnyOf" | "IsNoneOf" | "HasAnyOf" | "HasAllOf" | "HasNoneOf"
}

const property = PropertyApiName.annotateKey({ description: "The property the condition tests." })

/**
 * One condition of a query: a property, an operator and exactly the values that operator takes, its case named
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
    description: "One condition of a query: a property, an operator and exactly the values it takes."
  })
)

/**
 * Runtime type of {@link Condition}.
 *
 * @category models
 */
export type Condition = typeof Condition.Type

export declare namespace Condition {
  export type None = Extract<Condition, { readonly _tag: "None" }>
  export type One = Extract<Condition, { readonly _tag: "One" }>
  export type Two = Extract<Condition, { readonly _tag: "Two" }>
  export type Several = Extract<Condition, { readonly _tag: "Several" }>

  export namespace None {
    export interface Encoded {
      readonly _tag: "None"
      readonly property: PropertyApiName.Encoded
      readonly operator: NoValueOperator.Encoded
    }
  }

  export namespace One {
    export interface Encoded {
      readonly _tag: "One"
      readonly property: PropertyApiName.Encoded
      readonly operator: OneValueOperator.Encoded
      readonly value: ScalarValue.Encoded
    }
  }

  export namespace Two {
    export interface Encoded {
      readonly _tag: "Two"
      readonly property: PropertyApiName.Encoded
      readonly operator: TwoValueOperator.Encoded
      readonly from: ScalarValue.Encoded
      readonly to: ScalarValue.Encoded
    }
  }

  export namespace Several {
    export interface Encoded {
      readonly _tag: "Several"
      readonly property: PropertyApiName.Encoded
      readonly operator: SeveralValueOperator.Encoded
      readonly values: A.NonEmptyReadonlyArray<ScalarValue.Encoded>
    }
  }

  export type Encoded = None.Encoded | One.Encoded | Two.Encoded | Several.Encoded
}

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
