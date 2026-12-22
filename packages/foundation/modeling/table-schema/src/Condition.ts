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

import { PropertyApiName } from "./Identifier.ts"
import { ScalarValue } from "./Value.ts"
import { $I } from "./internal/identity.ts"

/**
 * Whether a filter's text is empty or holds only whitespace.
 *
 * @category predicates
 */
export const isBlankText = S.is(
  S.String.check(S.isPattern(/^\s*$/u, { expected: "text that is empty or only whitespace" }))
)

/**
 * What a filter condition asks of a column: today's comparisons, then the additions.
 *
 * **Details**
 *
 * What a condition asks of a column: today's comparisons (is, is not, contains, does not contain, the four bounds, is between, has any of, has none of, is empty, is not empty), then the additions (starts with, ends with, and a list's has any, all or none of). Each writes one shape of the port's tree. The words depend on the {@link ConditionKind} (`QueryWords.data.ts`): `Lt` on a day reads "Is before".
 *
 * @see {@link ConditionOperator.Encoded} for the input alternatives including `"Lt"` and `"Gt"`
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

export type ConditionOperator = typeof ConditionOperator.Type

export declare namespace ConditionOperator {
  /**
   * `ConditionOperator` on the wire.
   *
   * @see {@link ConditionOperator} for the schema that distinguishes the cases including `"Lt"` and `"Gt"`
   * @category models
   */
  export type Encoded =
    | "Lt"
    | "Gt"
    | "Lte"
    | "Gte"
    | "Contains"
    | "StartsWith"
    | "EndsWith"
    | "Is"
    | "IsNot"
    | "DoesNotContain"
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
 * The kind of column a condition is on, for its comparisons and words.
 *
 * **Details**
 *
 * The kind of column a condition is on, as today's filter variants name them (text, number, date, select, boolean) and the two kinds today's table does not filter (a list, a group of fields). It determines which {@link ConditionOperator} values a column accepts and how they read: `Lt` reads "Is less than" on a number and "Is before" on a day.
 *
 * @see {@link ConditionKind.Encoded} for the input alternatives including `"Number"` and `"Boolean"`
 * @category models
 */
export const ConditionKind = LiteralKit(["Text", "Number", "Date", "Select", "Boolean", "List", "Fields"]).pipe(
  $I.annotate("ConditionKind", { description: "The kind of column a condition is on, for its comparisons and words." })
)

export type ConditionKind = typeof ConditionKind.Type

export declare namespace ConditionKind {
  /**
   * `ConditionKind` on the wire.
   *
   * @see {@link ConditionKind} for the schema that distinguishes the cases including `"Number"` and `"Boolean"`
   * @category models
   */
  export type Encoded = "Number" | "Boolean" | "Text" | "Date" | "Select" | "List" | "Fields"
}

/**
 * How the conditions of a query join: every one must match, or any one.
 *
 * @see {@link Join.Encoded} for the input alternatives `"And"` and `"Or"`
 * @category models
 */
export const Join = LiteralKit(["And", "Or"]).pipe(
  $I.annotate("Join", { description: "How the conditions of a query join: every one must match, or any one." })
)

export type Join = typeof Join.Type

export declare namespace Join {
  /**
   * `Join` on the wire.
   *
   * @see {@link Join} for the schema that distinguishes the cases `"And"` and `"Or"`
   * @category models
   */
  export type Encoded = "And" | "Or"
}

/**
 * A filter condition's operator that takes no value.
 *
 * **Details**
 *
 * The {@link ConditionOperator} cases that take no value: "is not set", "is set".
 *
 * @see {@link NoValueOperator.Encoded} for the input alternatives `"IsNotSet"` and `"IsSet"`
 * @category models
 */
export const NoValueOperator = ConditionOperator.pick(["IsNotSet", "IsSet"]).pipe(
  $I.annotate("NoValueOperator", { description: "A filter condition's operator that takes no value." })
)

export type NoValueOperator = typeof NoValueOperator.Type

export declare namespace NoValueOperator {
  /**
   * `NoValueOperator` on the wire.
   *
   * @see {@link NoValueOperator} for the schema that distinguishes the cases `"IsNotSet"` and `"IsSet"`
   * @category models
   */
  export type Encoded = "IsNotSet" | "IsSet"
}

/**
 * A filter condition's operator that takes one value.
 *
 * **Details**
 *
 * The {@link ConditionOperator} cases that take one value.
 *
 * @see {@link OneValueOperator.Encoded} for the input alternatives including `"Lt"` and `"Gt"`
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

export type OneValueOperator = typeof OneValueOperator.Type

export declare namespace OneValueOperator {
  /**
   * `OneValueOperator` on the wire.
   *
   * @see {@link OneValueOperator} for the schema that distinguishes the cases including `"Lt"` and `"Gt"`
   * @category models
   */
  export type Encoded =
    | "Lt"
    | "Gt"
    | "Lte"
    | "Gte"
    | "Contains"
    | "StartsWith"
    | "EndsWith"
    | "Is"
    | "IsNot"
    | "DoesNotContain"
}

/**
 * A filter condition's operator that takes both ends of a range.
 *
 * **Details**
 *
 * The {@link ConditionOperator} cases that take both ends of a range.
 *
 * @see {@link TwoValueOperator.Encoded} for the `"Between"` input for TwoValueOperator
 * @category models
 */
export const TwoValueOperator = ConditionOperator.pick(["Between"]).pipe(
  $I.annotate("TwoValueOperator", { description: "A filter condition's operator that takes both ends of a range." })
)

export type TwoValueOperator = typeof TwoValueOperator.Type

export declare namespace TwoValueOperator {
  /**
   * `TwoValueOperator` on the wire.
   *
   * @see {@link TwoValueOperator} for the schema that checks the `"Between"` input for TwoValueOperator
   * @category models
   */
  export type Encoded = "Between"
}

/**
 * A filter condition's operator that takes one or more values chosen from a list.
 *
 * **Details**
 *
 * The {@link ConditionOperator} cases that take one or more values chosen from a list.
 *
 * @see {@link SeveralValueOperator.Encoded} for the input alternatives including `"IsAnyOf"` and `"IsNoneOf"`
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

export type SeveralValueOperator = typeof SeveralValueOperator.Type

export declare namespace SeveralValueOperator {
  /**
   * `SeveralValueOperator` on the wire.
   *
   * @see {@link SeveralValueOperator} for the schema that distinguishes the cases including `"IsAnyOf"` and `"IsNoneOf"`
   * @category models
   */
  export type Encoded = "IsAnyOf" | "IsNoneOf" | "HasAnyOf" | "HasAllOf" | "HasNoneOf"
}

const property = PropertyApiName.annotateKey({ description: "The property the condition tests." })

/**
 * One condition of a query: a property, an operator and exactly the values it takes.
 *
 * **Details**
 *
 * One condition of a query: a property, an operator and exactly the values that operator takes, its case named by how many it takes (none for {@link NoValueOperator}, one for {@link OneValueOperator}, both ends of a range for {@link TwoValueOperator}, or a selection for {@link SeveralValueOperator}). "is between" with one end, or "is set" with a value, cannot be made.
 *
 * @see {@link Condition.Encoded} for the input alternatives including `None.Encoded` and `One.Encoded`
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

export type Condition = typeof Condition.Type

export declare namespace Condition {
  /**
   * A condition whose operator takes no value.
   *
   * @category models
   */
  export type None = Extract<Condition, { readonly _tag: "None" }>

  /**
   * The `None` case of `Condition` on the wire. See `Encoded`.
   *
   * @category models
   */
  export namespace None {
    /**
     * `Condition.None` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "None"
      readonly property: string
      readonly operator: "IsNotSet" | "IsSet"
    }
  }

  /**
   * A condition whose operator takes one value.
   *
   * @category models
   */
  export type One = Extract<Condition, { readonly _tag: "One" }>

  /**
   * The `One` case of `Condition` on the wire. See `Encoded`.
   *
   * @category models
   */
  export namespace One {
    /**
     * `Condition.One` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "One"
      readonly property: string
      readonly operator:
        | "Lt"
        | "Gt"
        | "Lte"
        | "Gte"
        | "Contains"
        | "StartsWith"
        | "EndsWith"
        | "Is"
        | "IsNot"
        | "DoesNotContain"
      readonly value: string | number | boolean
    }
  }

  /**
   * A condition over the two ends of a range.
   *
   * @category models
   */
  export type Two = Extract<Condition, { readonly _tag: "Two" }>

  /**
   * The `Two` case of `Condition` on the wire. See `Encoded`.
   *
   * @category models
   */
  export namespace Two {
    /**
     * `Condition.Two` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Two"
      readonly property: string
      readonly operator: "Between"
      readonly from: string | number | boolean
      readonly to: string | number | boolean
    }
  }

  /**
   * A condition over one or more chosen values.
   *
   * @category models
   */
  export type Several = Extract<Condition, { readonly _tag: "Several" }>

  /**
   * The `Several` case of `Condition` on the wire. See `Encoded`.
   *
   * @category models
   */
  export namespace Several {
    /**
     * `Condition.Several` on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Several"
      readonly property: string
      readonly operator: "IsAnyOf" | "IsNoneOf" | "HasAnyOf" | "HasAllOf" | "HasNoneOf"
      readonly values: readonly [string | number | boolean, ...ReadonlyArray<string | number | boolean>]
    }
  }

  /**
   * `Condition` on the wire.
   *
   * @see {@link Condition} for the schema that distinguishes the cases including `None.Encoded` and `One.Encoded`
   * @category models
   */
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
