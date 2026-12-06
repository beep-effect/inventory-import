/**
 * Which filter operators and operands a property type admits, and the check of a filter against an object type.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { PropertyTypeKind } from "../DataType/DataType.values.ts"
import type { PropertyApiName } from "../Identifier/Identifier.model.ts"
import { operandType, selectedType } from "../Property/Property.behavior.ts"
import type { PropertyDefinition } from "../Property/Property.model.ts"
import { PropertySelector, PropertyType } from "../Property/Property.model.ts"
import type { ScalarValue } from "../Value/Value.model.ts"
import { foldFilter } from "./Filter.behavior.ts"
import { ObjectFilter, PropertyFilter } from "./Filter.model.ts"

// -----------------------------------------------------------------------------
// Operators
// -----------------------------------------------------------------------------

/**
 * Every filter operator: the `type` tags of the filter union.
 *
 * **Details**
 *
 * The kit is built from the union's own discriminants, so an operator cannot
 * exist in one and be missing from the other.
 *
 * @category models
 * @since 0.0.0
 */
export const FilterOperator = LiteralKit(ObjectFilter.discriminants).pipe(
  $I.annotate("FilterOperator", {
    description: "Every filter operator: the type tags of the filter union."
  })
)

/**
 * Runtime type of {@link FilterOperator}.
 *
 * @category models
 * @since 0.0.0
 */
export type FilterOperator = typeof FilterOperator.Type

/**
 * Companion namespace for {@link FilterOperator}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace FilterOperator {
  /**
   * Encoded form of {@link FilterOperator}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = ObjectFilter.Encoded["type"]
}

/**
 * Operators that test one property: every operator except the logical combinators.
 *
 * **Example** (Tell a property operator from a combinator)
 *
 * ```ts import.meta.vitest name="Tell a property operator from a combinator"
 * import * as S from "effect/Schema"
 * import { PropertyOperator } from "./index.ts"
 *
 * const isPropertyOperator = S.is(PropertyOperator)
 * const verdicts = [isPropertyOperator("Eq"), isPropertyOperator("And"), PropertyOperator.literals.length]
 * verdicts // => [true, false, 11]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const PropertyOperator = FilterOperator.omit(["And", "Or", "Not"]).pipe(
  $I.annotate("PropertyOperator", {
    description: "Operators that test one property: every filter operator except the logical combinators."
  })
)

/**
 * Runtime type of {@link PropertyOperator}.
 *
 * @category models
 * @since 0.0.0
 */
export type PropertyOperator = typeof PropertyOperator.Type

/**
 * Companion namespace for {@link PropertyOperator}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyOperator {
  /**
   * Encoded form of {@link PropertyOperator}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = Exclude<FilterOperator.Encoded, "And" | "Or" | "Not">
}

/**
 * Operators that compare a property with one value: the four orderings and equality.
 *
 * **Example** (List the comparison operators)
 *
 * ```ts import.meta.vitest name="List the comparison operators"
 * import { ComparisonOperator } from "./index.ts"
 *
 * ComparisonOperator.literals // => ["Lt", "Gt", "Lte", "Gte", "Eq"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const ComparisonOperator = FilterOperator.pick(["Lt", "Gt", "Lte", "Gte", "Eq"]).pipe(
  $I.annotate("ComparisonOperator", {
    description: "Operators that compare a property with one value: the four orderings and equality."
  })
)

/**
 * Runtime type of {@link ComparisonOperator}.
 *
 * @category models
 * @since 0.0.0
 */
export type ComparisonOperator = typeof ComparisonOperator.Type

/**
 * Companion namespace for {@link ComparisonOperator}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ComparisonOperator {
  /**
   * Encoded form of {@link ComparisonOperator}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = "Lt" | "Gt" | "Lte" | "Gte" | "Eq"
}

/**
 * Operators that test membership or presence: one of a list, null or not, array contains.
 *
 * **Example** (List the membership operators)
 *
 * ```ts import.meta.vitest name="List the membership operators"
 * import { MembershipOperator } from "./index.ts"
 *
 * MembershipOperator.literals // => ["In", "IsNull", "Contains"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const MembershipOperator = FilterOperator.pick(["In", "IsNull", "Contains"]).pipe(
  $I.annotate("MembershipOperator", {
    description: "Operators that test membership or presence: one of a list, null or not, array contains."
  })
)

/**
 * Runtime type of {@link MembershipOperator}.
 *
 * @category models
 * @since 0.0.0
 */
export type MembershipOperator = typeof MembershipOperator.Type

/**
 * Companion namespace for {@link MembershipOperator}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace MembershipOperator {
  /**
   * Encoded form of {@link MembershipOperator}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = "In" | "IsNull" | "Contains"
}

/**
 * Operators that match a text property against a piece of text, ignoring case and accents.
 *
 * **Example** (List the text operators)
 *
 * ```ts import.meta.vitest name="List the text operators"
 * import { TextOperator } from "./index.ts"
 *
 * TextOperator.literals // => ["ContainsText", "StartsWith", "EndsWith"]
 * ```
 *
 * @category models
 */
export const TextOperator = FilterOperator.pick(["ContainsText", "StartsWith", "EndsWith"]).pipe(
  $I.annotate("TextOperator", {
    description: "Operators that match a text property against a piece of text, ignoring case and accents."
  })
)

/**
 * Runtime type of {@link TextOperator}.
 *
 * @category models
 */
export type TextOperator = typeof TextOperator.Type

/**
 * Companion namespace for {@link TextOperator}.
 *
 * @category type-level
 */
export declare namespace TextOperator {
  /**
   * Encoded form of {@link TextOperator}.
   *
   * @category type-level
   */
  export type Encoded = "ContainsText" | "StartsWith" | "EndsWith"
}

/**
 * Operators that combine filters rather than test a property.
 *
 * **Example** (List the logical operators)
 *
 * ```ts import.meta.vitest name="List the logical operators"
 * import { LogicalOperator } from "./index.ts"
 *
 * LogicalOperator.literals // => ["And", "Or", "Not"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const LogicalOperator = FilterOperator.pick(["And", "Or", "Not"]).pipe(
  $I.annotate("LogicalOperator", {
    description: "Operators that combine filters rather than test a property."
  })
)

/**
 * Runtime type of {@link LogicalOperator}.
 *
 * @category models
 * @since 0.0.0
 */
export type LogicalOperator = typeof LogicalOperator.Type

/**
 * Companion namespace for {@link LogicalOperator}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace LogicalOperator {
  /**
   * Encoded form of {@link LogicalOperator}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = "And" | "Or" | "Not"
}

// -----------------------------------------------------------------------------
// Property type -> operators
// -----------------------------------------------------------------------------

// Each row keeps its literals (`as const`), so a type can read which operators a tag allows (`OperatorOf`).
const identityOperators = ["Eq", "In", "IsNull"] as const
const orderedOperators = [...identityOperators, "Lt", "Gt", "Lte", "Gte"] as const
// Text is ordered, and matches a piece of text with the three text leaves.
const textOperators = [...orderedOperators, "ContainsText", "StartsWith", "EndsWith"] as const
const arrayOperators = ["Contains", "IsNull"] as const
const structOperators = ["IsNull"] as const

/**
 * The operators each property type admits, keyed by type tag.
 *
 * **Example** (Look up the operators of a type tag)
 *
 * ```ts import.meta.vitest name="Look up the operators of a type tag"
 * import * as A from "effect/Array"
 * import { allowedOperators } from "./index.ts"
 *
 * const allows = (operators: ReadonlyArray<string>, operator: string) => A.contains(operators, operator)
 * const verdicts = [
 *   allows(allowedOperators.Short, "Gte"),
 *   allows(allowedOperators.Boolean, "Gte"),
 *   allows(allowedOperators.String, "Regex"),
 *   allows(allowedOperators.String, "StartsWith"),
 *   allows(allowedOperators.Integer, "StartsWith"),
 *   allowedOperators.Struct,
 * ]
 * verdicts // => [true, false, false, true, false, ["IsNull"]]
 * ```
 *
 * @category policies
 * @since 0.0.0
 */
export const allowedOperators = {
  Boolean: identityOperators,
  Byte: orderedOperators,
  Short: orderedOperators,
  Integer: orderedOperators,
  Long: orderedOperators,
  Float: orderedOperators,
  Double: orderedOperators,
  Decimal: orderedOperators,
  String: textOperators,
  Date: orderedOperators,
  Timestamp: orderedOperators,

  Array: arrayOperators,
  Struct: structOperators
} as const satisfies { readonly [K in PropertyTypeKind]: ReadonlyArray<PropertyOperator> }

/**
 * The operators a tag allows, as a type: read from {@link allowedOperators}, so the two never disagree.
 *
 * @category type-level
 * @since 0.0.0
 */
export type OperatorOf<T extends PropertyTypeKind> = (typeof allowedOperators)[T][number]

/**
 * The operators a property of the given type admits, looking through arrays to their elements.
 *
 * **Details**
 *
 * A filter on an array property applies an element operator to every element:
 * the wire has no wrapper for "some element is less than 5", it is `lt` on the
 * array property itself. So an array admits `contains`, `isNull` and whatever
 * its element type admits.
 *
 * **Example** (An array of integers admits the orderings)
 *
 * ```ts import.meta.vitest name="An array of integers admits the orderings"
 * import * as A from "effect/Array"
 * import { IntegerType } from "../DataType/index.ts"
 * import { ArrayType } from "../Property/index.ts"
 * import { operatorsOf } from "./index.ts"
 *
 * const operators = operatorsOf(ArrayType.make({ elementType: IntegerType.make({}) }))
 * const verdicts = [A.contains(operators, "Contains"), A.contains(operators, "Lt"), A.contains(operators, "Regex")]
 * verdicts // => [true, true, false]
 * ```
 *
 * @category policies
 * @since 0.0.0
 */
export const operatorsOf = (type: PropertyType): ReadonlyArray<PropertyOperator> =>
  PropertyType.guards.Array(type)
    ? A.union(allowedOperators.Array, operatorsOf(type.elementType))
    : allowedOperators[type.type]

// -----------------------------------------------------------------------------
// Property type -> operands
// -----------------------------------------------------------------------------

/**
 * The forms a comparison operand takes on the wire, one per JSON scalar.
 *
 * **Example** (List the operand families)
 *
 * ```ts import.meta.vitest name="List the operand families"
 * import { OperandFamily } from "./index.ts"
 *
 * OperandFamily.literals // => ["Text", "Number", "Boolean"]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const OperandFamily = LiteralKit(["Text", "Number", "Boolean"]).pipe(
  $I.annotate("OperandFamily", {
    description: "The forms a comparison operand takes on the wire, one per JSON scalar."
  })
)

/**
 * Runtime type of {@link OperandFamily}.
 *
 * @category models
 * @since 0.0.0
 */
export type OperandFamily = typeof OperandFamily.Type

/**
 * Companion namespace for {@link OperandFamily}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace OperandFamily {
  /**
   * Encoded form of {@link OperandFamily}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = "Text" | "Number" | "Boolean"
}

/**
 * The family of a wire operand: which JSON scalar it is.
 *
 * **Example** (Classify operands by their JSON form)
 *
 * ```ts import.meta.vitest name="Classify operands by their JSON form"
 * import { operandFamily } from "./index.ts"
 *
 * const families = [operandFamily("Ishmael"), operandFamily("2021-01-04"), operandFamily(3.5), operandFamily(true)]
 * families // => ["Text", "Text", "Number", "Boolean"]
 * ```
 *
 * @category getters
 * @since 0.0.0
 */
export const operandFamily: (operand: ScalarValue) => OperandFamily = Match.type<ScalarValue>().pipe(
  Match.when(P.isString, () => OperandFamily.Enum.Text),
  Match.when(P.isNumber, () => OperandFamily.Enum.Number),
  Match.when(P.isBoolean, () => OperandFamily.Enum.Boolean),
  Match.exhaustive
)

const textOperand: ReadonlyArray<OperandFamily> = ["Text"]
const numberOperand: ReadonlyArray<OperandFamily> = ["Number"]
const noOperand: ReadonlyArray<OperandFamily> = A.empty()

/**
 * The operand families a comparison with each property type admits, keyed by type tag.
 *
 * @category policies
 * @since 0.0.0
 */
export const allowedOperands: { readonly [K in PropertyTypeKind]: ReadonlyArray<OperandFamily> } = {
  Boolean: ["Boolean"],
  Byte: numberOperand,
  Short: numberOperand,
  Integer: numberOperand,
  Long: ["Text", "Number"],
  Float: numberOperand,
  Double: numberOperand,
  Decimal: ["Text", "Number"],
  String: textOperand,
  Date: textOperand,
  Timestamp: textOperand,

  Array: noOperand,
  Struct: noOperand
}

/**
 * The operand families a comparison with a property of the given type admits, looking through arrays to their elements.
 *
 * **Example** (An array of longs compares as a long does)
 *
 * ```ts import.meta.vitest name="An array of longs compares as a long does"
 * import { LongType } from "../DataType/index.ts"
 * import { ArrayType } from "../Property/index.ts"
 * import { operandsOf } from "./index.ts"
 *
 * operandsOf(ArrayType.make({ elementType: LongType.make({}) })) // => ["Text", "Number"]
 * ```
 *
 * @category policies
 * @since 0.0.0
 */
export const operandsOf = (type: PropertyType): ReadonlyArray<OperandFamily> => allowedOperands[operandType(type).type]

// -----------------------------------------------------------------------------
// Violations
// -----------------------------------------------------------------------------

const FilterViolationKind = LiteralKit(["UnknownProperty", "OperatorNotAllowed", "OperandMismatch", "EmptyCombinator"])

/**
 * A filter tests a property, or a struct field, that the object type does not declare.
 *
 * @category models
 * @since 0.0.0
 */
export class UnknownProperty extends S.Opaque<UnknownProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("UnknownProperty"),
    operator: PropertyOperator.annotateKey({ description: "Operator of the offending filter." }),
    property: PropertySelector.annotateKey({ description: "Selector that resolves to nothing." })
  }).pipe(
    $I.annotate("UnknownProperty", {
      description: "A filter tests a property, or a struct field, that the object type does not declare."
    })
  )
) {}

/**
 * Companion namespace for {@link UnknownProperty}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace UnknownProperty {
  /**
   * Encoded form of {@link UnknownProperty}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "UnknownProperty"
    readonly operator: PropertyOperator.Encoded
    readonly property: PropertySelector.Encoded
  }
}

/**
 * A filter applies an operator that the property's type does not admit.
 *
 * @category models
 * @since 0.0.0
 */
export class OperatorNotAllowed extends S.Opaque<OperatorNotAllowed, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("OperatorNotAllowed"),
    operator: PropertyOperator.annotateKey({ description: "Operator of the offending filter." }),
    property: PropertySelector.annotateKey({ description: "Selector of the tested property." }),
    propertyType: PropertyTypeKind.annotateKey({ description: "Type tag of the tested property." }),
    allowed: S.Array(PropertyOperator).annotateKey({ description: "Operators the property's type admits." })
  }).pipe(
    $I.annotate("OperatorNotAllowed", {
      description: "A filter applies an operator that the property's type does not admit."
    })
  )
) {}

/**
 * Companion namespace for {@link OperatorNotAllowed}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace OperatorNotAllowed {
  /**
   * Encoded form of {@link OperatorNotAllowed}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "OperatorNotAllowed"
    readonly operator: PropertyOperator.Encoded
    readonly property: PropertySelector.Encoded
    readonly propertyType: PropertyTypeKind.Encoded
    readonly allowed: ReadonlyArray<PropertyOperator.Encoded>
  }
}

/**
 * A filter compares a property with an operand of a family its type does not admit.
 *
 * @category models
 * @since 0.0.0
 */
export class OperandMismatch extends S.Opaque<OperandMismatch, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("OperandMismatch"),
    operator: PropertyOperator.annotateKey({ description: "Operator of the offending filter." }),
    property: PropertySelector.annotateKey({ description: "Selector of the tested property." }),
    propertyType: PropertyTypeKind.annotateKey({ description: "Type tag of the tested property." }),
    operand: OperandFamily.annotateKey({ description: "Family of the operand that was given." }),
    expected: S.Array(OperandFamily).annotateKey({ description: "Families the property's type admits." })
  }).pipe(
    $I.annotate("OperandMismatch", {
      description: "A filter compares a property with an operand of a family its type does not admit."
    })
  )
) {}

/**
 * Companion namespace for {@link OperandMismatch}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace OperandMismatch {
  /**
   * Encoded form of {@link OperandMismatch}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "OperandMismatch"
    readonly operator: PropertyOperator.Encoded
    readonly property: PropertySelector.Encoded
    readonly propertyType: PropertyTypeKind.Encoded
    readonly operand: OperandFamily.Encoded
    readonly expected: ReadonlyArray<OperandFamily.Encoded>
  }
}

/**
 * An `and` or an `or` combines no filters at all.
 *
 * **Details**
 *
 * The platform accepts it: an empty `and` matches every object and an empty
 * `or` matches none. It is reported because it is almost always the result of
 * building a filter from an empty list by mistake.
 *
 * @category models
 * @since 0.0.0
 */
export class EmptyCombinator extends S.Opaque<EmptyCombinator, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("EmptyCombinator"),
    operator: S.Literals(["And", "Or"]).annotateKey({ description: "The combinator that has no operands." })
  }).pipe(
    $I.annotate("EmptyCombinator", {
      description: "An and or an or combines no filters at all."
    })
  )
) {}

/**
 * Companion namespace for {@link EmptyCombinator}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace EmptyCombinator {
  /**
   * Encoded form of {@link EmptyCombinator}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "EmptyCombinator"
    readonly operator: "And" | "Or"
  }
}

/**
 * One way a filter can disagree with the object type it is meant for.
 *
 * **Example** (Explain a violation in words)
 *
 * ```ts import.meta.vitest name="Explain a violation in words"
 * import { EmptyCombinator, FilterViolation } from "./index.ts"
 *
 * const explain = FilterViolation.match({
 *   unknownProperty: ({ operator }) => `${operator} tests an undeclared property`,
 *   operatorNotAllowed: ({ operator, propertyType }) => `${operator} does not apply to ${propertyType}`,
 *   operandMismatch: ({ operand, propertyType }) => `${propertyType} does not compare with ${operand}`,
 *   emptyCombinator: ({ operator }) => `${operator} has no operands`,
 * })
 * explain(EmptyCombinator.make({ operator: "Or" })) // => "or has no operands"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const FilterViolation = FilterViolationKind.mapMembers(() =>
  Tuple.make(UnknownProperty, OperatorNotAllowed, OperandMismatch, EmptyCombinator)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("FilterViolation", {
    description: "One way a filter can disagree with the object type it is meant for."
  })
)

/**
 * Runtime type of {@link FilterViolation}.
 *
 * @category models
 * @since 0.0.0
 */
export type FilterViolation = typeof FilterViolation.Type

/**
 * Companion namespace for {@link FilterViolation}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace FilterViolation {
  /**
   * Encoded form of {@link FilterViolation}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded =
    | UnknownProperty.Encoded
    | OperatorNotAllowed.Encoded
    | OperandMismatch.Encoded
    | EmptyCombinator.Encoded
}

// -----------------------------------------------------------------------------
// Checking a filter against an object type
// -----------------------------------------------------------------------------

type PropertyTable = Readonly<Record<PropertyApiName, PropertyDefinition>>

const oneComparand = (filter: { readonly value: ScalarValue }): ReadonlyArray<ScalarValue> => A.of(filter.value)
const noComparand = (): ReadonlyArray<ScalarValue> => A.empty()

const comparandsOf: (filter: PropertyFilter) => ReadonlyArray<ScalarValue> = PropertyFilter.match({
  Lt: oneComparand,
  Gt: oneComparand,
  Lte: oneComparand,
  Gte: oneComparand,
  Eq: oneComparand,
  In: ({ value }) => value,
  IsNull: noComparand,
  Contains: oneComparand,
  ContainsText: oneComparand,
  StartsWith: oneComparand,
  EndsWith: oneComparand
})

const checkTyped: {
  (dataType: PropertyType): (filter: PropertyFilter) => ReadonlyArray<FilterViolation>
  (filter: PropertyFilter, dataType: PropertyType): ReadonlyArray<FilterViolation>
} = dual(2, (filter: PropertyFilter, dataType: PropertyType): ReadonlyArray<FilterViolation> => {
  const allowed = operatorsOf(dataType)
  const expected = operandsOf(dataType)
  return A.contains(allowed, filter.type)
    ? pipe(
        comparandsOf(filter),
        A.map(operandFamily),
        A.dedupe,
        A.filter((operand) => !A.contains(expected, operand)),
        A.map((operand) =>
          OperandMismatch.make({
            operator: filter.type,
            property: filter.property,
            propertyType: dataType.type,
            operand,
            expected
          })
        )
      )
    : A.of(
        OperatorNotAllowed.make({
          operator: filter.type,
          property: filter.property,
          propertyType: dataType.type,
          allowed
        })
      )
})

const checkProperty = (properties: PropertyTable) => {
  // Outer none: the selector names something the table does not declare.
  // Inner none: it is declared, but its effective type cannot be read from a property table alone.
  const resolve = selectedType(properties)
  return (filter: PropertyFilter): ReadonlyArray<FilterViolation> =>
    O.match(resolve(filter.property), {
      onNone: () => A.of(UnknownProperty.make({ operator: filter.type, property: filter.property })),
      // Declared, but of a type a property table cannot tell: nothing to check the operator against.
      onSome: O.match({
        onNone: A.empty<FilterViolation>,
        onSome: (dataType) => checkTyped(filter, dataType)
      })
    })
}

const checkOperands =
  (operator: "And" | "Or") =>
  (results: ReadonlyArray<ReadonlyArray<FilterViolation>>): ReadonlyArray<FilterViolation> =>
    A.isReadonlyArrayEmpty(results) ? A.of(EmptyCombinator.make({ operator })) : A.flatten(results)

/**
 * Checks a filter against the properties of an object type and returns every violation, in tree order.
 *
 * @category validation
 * @since 0.0.0
 */
export const checkFilter: {
  (properties: PropertyTable): (filter: ObjectFilter) => ReadonlyArray<FilterViolation>
  (filter: ObjectFilter, properties: PropertyTable): ReadonlyArray<FilterViolation>
} = dual(2, (filter: ObjectFilter, properties: PropertyTable): ReadonlyArray<FilterViolation> =>
  foldFilter(filter, {
    property: checkProperty(properties),
    and: checkOperands("And"),
    or: checkOperands("Or"),
    not: identity
  })
)
