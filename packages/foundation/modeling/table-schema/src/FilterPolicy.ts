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
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyTypeKind } from "./DataTypeValues.ts"
import { ObjectFilter, PropertyFilter } from "./Filter.ts"
import { foldFilter } from "./FilterBehavior.ts"
import type { PropertyApiName } from "./Identifier.ts"
import type { PropertyDefinition } from "./Property.ts"
import { PropertySelector, PropertyType } from "./Property.ts"
import { operandType, selectedType } from "./PropertyBehavior.ts"
import type { ScalarValue } from "./Value.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Operators
// -----------------------------------------------------------------------------

/**
 * Every filter operator: the type tags of the filter union.
 *
 * **Details**
 *
 * Every filter operator: the `type` tags of the {@link ObjectFilter} union.
 *
 * The kit is built from the union's own discriminants, so an operator cannot
 * exist in one and be missing from the other.
 *
 * @see {@link FilterOperator.Encoded} for the input alternatives including `"Lt"` and `"Gt"`
 * @category models
 */
export const FilterOperator = LiteralKit(ObjectFilter.discriminants).pipe(
  $I.annotate("FilterOperator", {
    description: "Every filter operator: the type tags of the filter union."
  })
)

export type FilterOperator = typeof FilterOperator.Type

export declare namespace FilterOperator {
  /**
   * `FilterOperator` on the wire.
   *
   * @see {@link FilterOperator} for the schema that distinguishes the cases including `"Lt"` and `"Gt"`
   * @category models
   */
  export type Encoded =
    | "Lt"
    | "Gt"
    | "Lte"
    | "Gte"
    | "Eq"
    | "In"
    | "IsNull"
    | "Contains"
    | "ContainsText"
    | "StartsWith"
    | "EndsWith"
    | "And"
    | "Or"
    | "Not"
}

/**
 * Operators that test one property: every filter operator except the logical combinators.
 *
 * **Details**
 *
 * Operators that test one property: every {@link FilterOperator} except the {@link LogicalOperator} combinators.
 *
 * **Example** (Tell a property operator from a combinator)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PropertyOperator } from "@beep/table-schema/FilterPolicy"
 *
 * const isPropertyOperator = S.is(PropertyOperator)
 * const verdicts = [isPropertyOperator("Eq"), isPropertyOperator("And"), PropertyOperator.literals.length]
 * verdicts // => [true, false, 11]
 * ```
 *
 * @see {@link PropertyOperator.Encoded} for the input alternatives including `"Lt"` and `"Gt"`
 * @category models
 */
export const PropertyOperator = FilterOperator.omit(["And", "Or", "Not"]).pipe(
  $I.annotate("PropertyOperator", {
    description: "Operators that test one property: every filter operator except the logical combinators."
  })
)

export type PropertyOperator = typeof PropertyOperator.Type

export declare namespace PropertyOperator {
  /**
   * `PropertyOperator` on the wire.
   *
   * @see {@link PropertyOperator} for the schema that distinguishes the cases including `"Lt"` and `"Gt"`
   * @category models
   */
  export type Encoded =
    | "Lt"
    | "Gt"
    | "Lte"
    | "Gte"
    | "Eq"
    | "In"
    | "IsNull"
    | "Contains"
    | "ContainsText"
    | "StartsWith"
    | "EndsWith"
}

/**
 * Operators that compare a property with one value: the four orderings and equality.
 *
 * **Details**
 *
 * The matching {@link FilterOperator} tags are `Lt`, `Gt`, `Lte`, `Gte` and `Eq`.
 *
 * **Example** (List the comparison operators)
 *
 * ```ts
 * import { ComparisonOperator } from "@beep/table-schema/FilterPolicy"
 *
 * ComparisonOperator.literals // => ["Lt", "Gt", "Lte", "Gte", "Eq"]
 * ```
 *
 * @see {@link ComparisonOperator.Encoded} for the input alternatives including `"Lt"` and `"Gt"`
 * @category models
 */
export const ComparisonOperator = FilterOperator.pick(["Lt", "Gt", "Lte", "Gte", "Eq"]).pipe(
  $I.annotate("ComparisonOperator", {
    description: "Operators that compare a property with one value: the four orderings and equality."
  })
)

export type ComparisonOperator = typeof ComparisonOperator.Type

export declare namespace ComparisonOperator {
  /**
   * `ComparisonOperator` on the wire.
   *
   * @see {@link ComparisonOperator} for the schema that distinguishes the cases including `"Lt"` and `"Gt"`
   * @category models
   */
  export type Encoded = "Lt" | "Gt" | "Lte" | "Gte" | "Eq"
}

/**
 * Operators that test membership or presence: one of a list, null or not, array contains.
 *
 * **Details**
 *
 * The matching {@link FilterOperator} tags are `In`, `IsNull` and `Contains`.
 *
 * **Example** (List the membership operators)
 *
 * ```ts
 * import { MembershipOperator } from "@beep/table-schema/FilterPolicy"
 *
 * MembershipOperator.literals // => ["In", "IsNull", "Contains"]
 * ```
 *
 * @see {@link MembershipOperator.Encoded} for the input alternatives including `"In"` and `"IsNull"`
 * @category models
 */
export const MembershipOperator = FilterOperator.pick(["In", "IsNull", "Contains"]).pipe(
  $I.annotate("MembershipOperator", {
    description: "Operators that test membership or presence: one of a list, null or not, array contains."
  })
)

export type MembershipOperator = typeof MembershipOperator.Type

export declare namespace MembershipOperator {
  /**
   * `MembershipOperator` on the wire.
   *
   * @see {@link MembershipOperator} for the schema that distinguishes the cases including `"In"` and `"IsNull"`
   * @category models
   */
  export type Encoded = "In" | "IsNull" | "Contains"
}

/**
 * Operators that match a text property against a piece of text, ignoring case and accents.
 *
 * **Details**
 *
 * The matching {@link FilterOperator} tags are `ContainsText`, `StartsWith` and `EndsWith`.
 *
 * **Example** (List the text operators)
 *
 * ```ts
 * import { TextOperator } from "@beep/table-schema/FilterPolicy"
 *
 * TextOperator.literals // => ["ContainsText", "StartsWith", "EndsWith"]
 * ```
 *
 * @see {@link TextOperator.Encoded} for the input alternatives including `"ContainsText"` and `"StartsWith"`
 * @category models
 */
export const TextOperator = FilterOperator.pick(["ContainsText", "StartsWith", "EndsWith"]).pipe(
  $I.annotate("TextOperator", {
    description: "Operators that match a text property against a piece of text, ignoring case and accents."
  })
)

export type TextOperator = typeof TextOperator.Type

export declare namespace TextOperator {
  /**
   * `TextOperator` on the wire.
   *
   * @see {@link TextOperator} for the schema that distinguishes the cases including `"ContainsText"` and `"StartsWith"`
   * @category models
   */
  export type Encoded = "ContainsText" | "StartsWith" | "EndsWith"
}

/**
 * Operators that combine filters rather than test a property.
 *
 * **Details**
 *
 * The matching {@link FilterOperator} tags are `And`, `Or` and `Not`.
 *
 * **Example** (List the logical operators)
 *
 * ```ts
 * import { LogicalOperator } from "@beep/table-schema/FilterPolicy"
 *
 * LogicalOperator.literals // => ["And", "Or", "Not"]
 * ```
 *
 * @see {@link LogicalOperator.Encoded} for the input alternatives including `"And"` and `"Or"`
 * @category models
 */
export const LogicalOperator = FilterOperator.pick(["And", "Or", "Not"]).pipe(
  $I.annotate("LogicalOperator", {
    description: "Operators that combine filters rather than test a property."
  })
)

export type LogicalOperator = typeof LogicalOperator.Type

export declare namespace LogicalOperator {
  /**
   * `LogicalOperator` on the wire.
   *
   * @see {@link LogicalOperator} for the schema that distinguishes the cases including `"And"` and `"Or"`
   * @category models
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
 * ```ts
 * import * as A from "effect/Array"
 * import { allowedOperators } from "@beep/table-schema/FilterPolicy"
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
 * @category constants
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
} as const satisfies R.ReadonlyRecord<PropertyTypeKind, ReadonlyArray<PropertyOperator>>

/**
 * The operators a tag allows, as a type: read from {@link allowedOperators}, so the two never disagree.
 *
 * @category models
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
 * ```ts
 * import * as A from "effect/Array"
 * import { IntegerType } from "@beep/table-schema/DataType"
 * import { ArrayType } from "@beep/table-schema/Property"
 * import { operatorsOf } from "@beep/table-schema/FilterPolicy"
 *
 * const operators = operatorsOf(ArrayType.make({ elementType: IntegerType.make({}) }))
 * const verdicts = [A.contains(operators, "Contains"), A.contains(operators, "Lt"), A.contains(operators, "Regex")]
 * verdicts // => [true, true, false]
 * ```
 *
 * @category getters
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
 * **Details**
 *
 * {@link operandFamily} identifies the family of a {@link ScalarValue}.
 *
 * **Example** (List the operand families)
 *
 * ```ts
 * import { OperandFamily } from "@beep/table-schema/FilterPolicy"
 *
 * OperandFamily.literals // => ["Text", "Number", "Boolean"]
 * ```
 *
 * @see {@link OperandFamily.Encoded} for the input alternatives including `"Number"` and `"Boolean"`
 * @category models
 */
export const OperandFamily = LiteralKit(["Text", "Number", "Boolean"]).pipe(
  $I.annotate("OperandFamily", {
    description: "The forms a comparison operand takes on the wire, one per JSON scalar."
  })
)

export type OperandFamily = typeof OperandFamily.Type

export declare namespace OperandFamily {
  /**
   * `OperandFamily` on the wire.
   *
   * @see {@link OperandFamily} for the schema that distinguishes the cases including `"Number"` and `"Boolean"`
   * @category models
   */
  export type Encoded = "Number" | "Boolean" | "Text"
}

/**
 * The family of a wire operand: which JSON scalar it is.
 *
 * **Example** (Classify operands by their JSON form)
 *
 * ```ts
 * import { operandFamily } from "@beep/table-schema/FilterPolicy"
 *
 * const families = [operandFamily("Ishmael"), operandFamily("2021-01-04"), operandFamily(3.5), operandFamily(true)]
 * families // => ["Text", "Text", "Number", "Boolean"]
 * ```
 *
 * @category getters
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
 * @category constants
 */
export const allowedOperands: R.ReadonlyRecord<PropertyTypeKind, ReadonlyArray<OperandFamily>> = {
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
 * ```ts
 * import { LongType } from "@beep/table-schema/DataType"
 * import { ArrayType } from "@beep/table-schema/Property"
 * import { operandsOf } from "@beep/table-schema/FilterPolicy"
 *
 * operandsOf(ArrayType.make({ elementType: LongType.make({}) })) // => ["Text", "Number"]
 * ```
 *
 * @category getters
 */
export const operandsOf = (type: PropertyType): ReadonlyArray<OperandFamily> => allowedOperands[operandType(type).type]

// -----------------------------------------------------------------------------
// Violations
// -----------------------------------------------------------------------------

const FilterViolationKind = LiteralKit(["UnknownProperty", "OperatorNotAllowed", "OperandMismatch", "EmptyCombinator"])

/**
 * A filter tests a property, or a struct field, that the object type does not declare.
 *
 * @see {@link UnknownProperty.Encoded} for the `UnknownProperty` record with `operator` and `property`
 * @category models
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

export declare namespace UnknownProperty {
  /**
   * `UnknownProperty` on the wire.
   *
   * @see {@link UnknownProperty} for the schema that checks the `UnknownProperty` record with `operator` and `property`
   * @category models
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
 * **Details**
 *
 * {@link operatorsOf} lists the operators the type allows.
 *
 * @see {@link OperatorNotAllowed.Encoded} for the `OperatorNotAllowed` record with `operator` and `property`
 * @category models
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

export declare namespace OperatorNotAllowed {
  /**
   * `OperatorNotAllowed` on the wire.
   *
   * @see {@link OperatorNotAllowed} for the schema that checks the `OperatorNotAllowed` record with `operator` and `property`
   * @category models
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
 * **Details**
 *
 * {@link operandsOf} lists the {@link OperandFamily} values the type allows.
 *
 * @see {@link OperandMismatch.Encoded} for the `OperandMismatch` record with `operator` and `property`
 * @category models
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

export declare namespace OperandMismatch {
  /**
   * `OperandMismatch` on the wire.
   *
   * @see {@link OperandMismatch} for the schema that checks the `OperandMismatch` record with `operator` and `property`
   * @category models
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
 * An and or an or combines no filters at all.
 *
 * **Details**
 *
 * An `and` or an `or` combines no filters at all.
 *
 * The platform accepts it: an empty `and` matches every object and an empty
 * `or` matches none. {@link checkFilter} reports this because it usually means
 * building a filter from an empty list by mistake.
 *
 * @see {@link EmptyCombinator.Encoded} for the `EmptyCombinator` record with `operator`
 * @category models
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

export declare namespace EmptyCombinator {
  /**
   * `EmptyCombinator` on the wire.
   *
   * @see {@link EmptyCombinator} for the schema that checks the `EmptyCombinator` record with `operator`
   * @category models
   */
  export interface Encoded {
    readonly type: "EmptyCombinator"
    readonly operator: "And" | "Or"
  }
}

/**
 * One way a filter can disagree with the object type it is meant for.
 *
 * **Details**
 *
 * {@link checkFilter} returns one violation for each disagreement it finds.
 *
 * **Example** (Explain a violation in words)
 *
 * ```ts
 * import { EmptyCombinator, FilterViolation } from "@beep/table-schema/FilterPolicy"
 *
 * const explain = FilterViolation.match({
 *   UnknownProperty: ({ operator }) => `${operator} tests an undeclared property`,
 *   OperatorNotAllowed: ({ operator, propertyType }) => `${operator} does not apply to ${propertyType}`,
 *   OperandMismatch: ({ operand, propertyType }) => `${propertyType} does not compare with ${operand}`,
 *   EmptyCombinator: ({ operator }) => `${operator} has no operands`,
 * })
 * explain(EmptyCombinator.make({ operator: "Or" })) // => "Or has no operands"
 * ```
 *
 * @see {@link FilterViolation.Encoded} for the input alternatives including `UnknownProperty.Encoded` and `OperatorNotAllowed.Encoded`
 * @category models
 */
export const FilterViolation = FilterViolationKind.mapMembers(() =>
  Tuple.make(UnknownProperty, OperatorNotAllowed, OperandMismatch, EmptyCombinator)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("FilterViolation", {
    description: "One way a filter can disagree with the object type it is meant for."
  })
)

export type FilterViolation = typeof FilterViolation.Type

export declare namespace FilterViolation {
  /**
   * `FilterViolation` on the wire.
   *
   * @see {@link FilterViolation} for the schema that distinguishes the cases including `UnknownProperty.Encoded` and `OperatorNotAllowed.Encoded`
   * @category models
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

type PropertyTable = R.ReadonlyRecord<PropertyApiName, PropertyDefinition>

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
  (filter: PropertyFilter, dataType: PropertyType): ReadonlyArray<FilterViolation>
  (dataType: PropertyType): (filter: PropertyFilter) => ReadonlyArray<FilterViolation>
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
 * @category getters
 */
export const checkFilter: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Refuse an order test on a yes or no, in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { BooleanType, StringType } from "@beep/table-schema/DataType"
   * import { gt } from "@beep/table-schema/FilterBehavior"
   * import { checkFilter } from "@beep/table-schema/FilterPolicy"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   *
   * const properties = {
   *   [PropertyApiName.make("name")]: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *   [PropertyApiName.make("active")]: PropertyDefinition.make({ dataType: BooleanType.make({}) })
   * }
   * const found = pipe(gt("active", true), checkFilter(properties))
   * A.map(found, (violation) => violation.type) // => ["OperatorNotAllowed"]
   * ```
   */
  (properties: PropertyTable): (filter: ObjectFilter) => ReadonlyArray<FilterViolation>
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Admit a test on a name)
   *
   * ```ts
   * import { BooleanType, StringType } from "@beep/table-schema/DataType"
   * import { eq } from "@beep/table-schema/FilterBehavior"
   * import { checkFilter } from "@beep/table-schema/FilterPolicy"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   *
   * const properties = {
   *   [PropertyApiName.make("name")]: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *   [PropertyApiName.make("active")]: PropertyDefinition.make({ dataType: BooleanType.make({}) })
   * }
   * checkFilter(eq("name", "Washer"), properties) // => []
   * ```
   */
  (filter: ObjectFilter, properties: PropertyTable): ReadonlyArray<FilterViolation>
} = dual(2, (filter: ObjectFilter, properties: PropertyTable): ReadonlyArray<FilterViolation> =>
  foldFilter(filter, {
    property: checkProperty(properties),
    and: checkOperands("And"),
    or: checkOperands("Or"),
    not: identity
  })
)
