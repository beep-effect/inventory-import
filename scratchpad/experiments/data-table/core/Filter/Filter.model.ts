/**
 * Comparison, membership, null tests and logical filters for table rows.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { PropertySelector } from "../Property/Property.model.ts"
import { ScalarValue } from "../Value/Value.model.ts"
import { RecursiveArraySizeHint } from "../internal/RecursionHint.ts"

// -----------------------------------------------------------------------------
// Literal domains
// -----------------------------------------------------------------------------

const comparandField = ScalarValue.annotateKey({ description: "Value the property is compared with." })

/**
 * Matches objects whose property is less than a value.
 *
 * @category models
 * @since 0.0.0
 */
export class LessThan extends S.Opaque<LessThan, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Lt"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("LessThan", { description: "Matches objects whose property is less than a value." })
  )
) {}

/**
 * Companion namespace for {@link LessThan}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace LessThan {
  /**
   * Encoded form of {@link LessThan}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Lt"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

/**
 * Matches objects whose property is greater than a value.
 *
 * @category models
 * @since 0.0.0
 */
export class GreaterThan extends S.Opaque<GreaterThan, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Gt"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("GreaterThan", { description: "Matches objects whose property is greater than a value." })
  )
) {}

/**
 * Companion namespace for {@link GreaterThan}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace GreaterThan {
  /**
   * Encoded form of {@link GreaterThan}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Gt"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

/**
 * Matches objects whose property is less than or equal to a value.
 *
 * @category models
 * @since 0.0.0
 */
export class LessThanOrEqual extends S.Opaque<LessThanOrEqual, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Lte"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("LessThanOrEqual", {
      description: "Matches objects whose property is less than or equal to a value."
    })
  )
) {}

/**
 * Companion namespace for {@link LessThanOrEqual}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace LessThanOrEqual {
  /**
   * Encoded form of {@link LessThanOrEqual}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Lte"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

/**
 * Matches objects whose property is greater than or equal to a value.
 *
 * @category models
 * @since 0.0.0
 */
export class GreaterThanOrEqual extends S.Opaque<GreaterThanOrEqual, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Gte"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("GreaterThanOrEqual", {
      description: "Matches objects whose property is greater than or equal to a value."
    })
  )
) {}

/**
 * Companion namespace for {@link GreaterThanOrEqual}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace GreaterThanOrEqual {
  /**
   * Encoded form of {@link GreaterThanOrEqual}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Gte"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

/**
 * Matches objects whose property equals a value.
 *
 * @category models
 * @since 0.0.0
 */
export class Equals extends S.Opaque<Equals, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Eq"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("Equals", { description: "Matches objects whose property equals a value." })
  )
) {}

/**
 * Companion namespace for {@link Equals}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace Equals {
  /**
   * Encoded form of {@link Equals}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Eq"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

/**
 * Matches objects whose property equals any of the listed values.
 *
 * **Gotchas**
 *
 * An empty list matches every object, not none.
 *
 * @category models
 * @since 0.0.0
 */
export class OneOf extends S.Opaque<OneOf, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("In"),
    property: PropertySelector,
    value: S.Array(ScalarValue).annotateKey({ description: "Values of which the property must equal one." })
  }).pipe($I.annotate("OneOf", { description: "Matches objects whose property equals any of the listed values." }))
) {}

/**
 * Companion namespace for {@link OneOf}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace OneOf {
  /**
   * Encoded form of {@link OneOf}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "In"
    readonly property: PropertySelector.Encoded
    readonly value: ReadonlyArray<ScalarValue.Encoded>
  }
}

/**
 * Matches objects by whether their property has a value at all.
 *
 * @category models
 * @since 0.0.0
 */
export class IsNull extends S.Opaque<IsNull, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("IsNull"),
    property: PropertySelector,
    value: S.Boolean.annotateKey({
      description: "True to match objects without a value, false to match those with one."
    })
  }).pipe($I.annotate("IsNull", { description: "Matches objects by whether their property has a value at all." }))
) {}

/**
 * Companion namespace for {@link IsNull}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace IsNull {
  /**
   * Encoded form of {@link IsNull}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "IsNull"
    readonly property: PropertySelector.Encoded
    readonly value: boolean
  }
}

/**
 * Matches objects whose array property contains a value.
 *
 * @category models
 * @since 0.0.0
 */
export class Contains extends S.Opaque<Contains, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Contains"),
    property: PropertySelector,
    value: ScalarValue.annotateKey({ description: "Value the array must contain." })
  }).pipe($I.annotate("Contains", { description: "Matches objects whose array property contains a value." }))
) {}

/**
 * Companion namespace for {@link Contains}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace Contains {
  /**
   * Encoded form of {@link Contains}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Contains"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

/**
 * Matches objects whose text property contains a value, ignoring case and accents.
 *
 * **Details**
 *
 * Case and accents are ignored: both sides are decomposed, their marks removed and lower-cased in the reader's
 * language. Only a text property admits it.
 *
 * @category models
 */
export class ContainsText extends S.Opaque<ContainsText, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("ContainsText"),
    property: PropertySelector,
    value: ScalarValue.annotateKey({ description: "Text the property is matched against." })
  }).pipe(
    $I.annotate("ContainsText", {
      description: "Matches objects whose text property contains a value, ignoring case and accents."
    })
  )
) {}

/**
 * Companion namespace for {@link ContainsText}.
 *
 * @category type-level
 */
export declare namespace ContainsText {
  /**
   * Encoded form of {@link ContainsText}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly type: "ContainsText"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

/**
 * Matches objects whose text property starts with a value, ignoring case and accents.
 *
 * **Details**
 *
 * Case and accents are ignored: both sides are decomposed, their marks removed and lower-cased in the reader's
 * language. Only a text property admits it.
 *
 * @category models
 */
export class StartsWith extends S.Opaque<StartsWith, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("StartsWith"),
    property: PropertySelector,
    value: ScalarValue.annotateKey({ description: "Text the property is matched against." })
  }).pipe(
    $I.annotate("StartsWith", {
      description: "Matches objects whose text property starts with a value, ignoring case and accents."
    })
  )
) {}

/**
 * Companion namespace for {@link StartsWith}.
 *
 * @category type-level
 */
export declare namespace StartsWith {
  /**
   * Encoded form of {@link StartsWith}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly type: "StartsWith"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

/**
 * Matches objects whose text property ends with a value, ignoring case and accents.
 *
 * **Details**
 *
 * Case and accents are ignored: both sides are decomposed, their marks removed and lower-cased in the reader's
 * language. Only a text property admits it.
 *
 * @category models
 */
export class EndsWith extends S.Opaque<EndsWith, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("EndsWith"),
    property: PropertySelector,
    value: ScalarValue.annotateKey({ description: "Text the property is matched against." })
  }).pipe(
    $I.annotate("EndsWith", {
      description: "Matches objects whose text property ends with a value, ignoring case and accents."
    })
  )
) {}

/**
 * Companion namespace for {@link EndsWith}.
 *
 * @category type-level
 */
export declare namespace EndsWith {
  /**
   * Encoded form of {@link EndsWith}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly type: "EndsWith"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

type RecursiveObjectFilter = PropertyFilter | And | Or | Not

const suspendedObjectFilter = S.suspend((): S.Codec<RecursiveObjectFilter, ObjectFilter.Encoded> => ObjectFilter)

/**
 * Matches objects that satisfy every listed filter.
 *
 * @category models
 * @since 0.0.0
 */
export class And extends S.Opaque<And, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("And"),
    filters: S.Array(suspendedObjectFilter)
      .check(RecursiveArraySizeHint)
      .annotateKey({ description: "Filters that must all match." })
  }).pipe($I.annotate("And", { description: "Matches objects that satisfy every listed filter." }))
) {}

/**
 * Companion namespace for {@link And}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace And {
  /**
   * Encoded form of {@link And}, declared explicitly because the filter is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "And"
    readonly filters: ReadonlyArray<ObjectFilter.Encoded>
  }
}

/**
 * Matches objects that satisfy at least one of the listed filters.
 *
 * @category models
 * @since 0.0.0
 */
export class Or extends S.Opaque<Or, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Or"),
    filters: S.Array(suspendedObjectFilter)
      .check(RecursiveArraySizeHint)
      .annotateKey({ description: "Filters of which one must match." })
  }).pipe($I.annotate("Or", { description: "Matches objects that satisfy at least one of the listed filters." }))
) {}

/**
 * Companion namespace for {@link Or}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace Or {
  /**
   * Encoded form of {@link Or}, declared explicitly because the filter is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Or"
    readonly filters: ReadonlyArray<ObjectFilter.Encoded>
  }
}

/**
 * Matches objects that do not satisfy a filter.
 *
 * @category models
 * @since 0.0.0
 */
export class Not extends S.Opaque<Not, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Not"),
    filter: suspendedObjectFilter.annotateKey({ description: "Filter that must not match." })
  }).pipe($I.annotate("Not", { description: "Matches objects that do not satisfy a filter." }))
) {}

/**
 * Companion namespace for {@link Not}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace Not {
  /**
   * Encoded form of {@link Not}, declared explicitly because the filter is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export interface Encoded {
    readonly type: "Not"
    readonly filter: ObjectFilter.Encoded
  }
}

// -----------------------------------------------------------------------------
// The filter unions
// -----------------------------------------------------------------------------

const ObjectFilterKind = LiteralKit([
  "Lt",
  "Gt",
  "Lte",
  "Gte",
  "Eq",
  "In",
  "IsNull",
  "Contains",
  "ContainsText",
  "StartsWith",
  "EndsWith",
  "And",
  "Or",
  "Not"
])

const PropertyFilterKind = ObjectFilterKind.omit(["And", "Or", "Not"])

/**
 * A filter that tests exactly one property: every {@link ObjectFilter} case except the logical combinators.
 *
 * **Example** (Read the property a leaf filter tests)
 *
 * ```ts import.meta.vitest name="Read the property a leaf filter tests"
 * import * as S from "effect/Schema"
 * import { PropertyApiName } from "../Identifier/index.ts"
 * import { PropertyByName } from "../Property/index.ts"
 * import { And, GreaterThan, PropertyFilter } from "./index.ts"
 *
 * const older = GreaterThan.make({ property: PropertyByName.make({ apiName: PropertyApiName.make("age") }), value: 21 })
 * const isLeaf = S.is(PropertyFilter)
 * const facts = [isLeaf(older), isLeaf(And.make({ filters: [older] })), older.property.type, PropertyFilter.discriminants.length]
 * facts // => [true, false, "Property", 11]
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const PropertyFilter = PropertyFilterKind.mapMembers(() =>
  Tuple.make(
    LessThan,
    GreaterThan,
    LessThanOrEqual,
    GreaterThanOrEqual,
    Equals,
    OneOf,
    IsNull,
    Contains,
    ContainsText,
    StartsWith,
    EndsWith
  )
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("PropertyFilter", {
    description: "A filter that tests exactly one property of an object."
  })
)

/**
 * Runtime type of {@link PropertyFilter}.
 *
 * @category models
 * @since 0.0.0
 */
export type PropertyFilter = typeof PropertyFilter.Type

/**
 * Companion namespace for {@link PropertyFilter}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace PropertyFilter {
  /**
   * Encoded form of {@link PropertyFilter}.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded =
    | LessThan.Encoded
    | GreaterThan.Encoded
    | LessThanOrEqual.Encoded
    | GreaterThanOrEqual.Encoded
    | Equals.Encoded
    | OneOf.Encoded
    | IsNull.Encoded
    | Contains.Encoded
    | ContainsText.Encoded
    | StartsWith.Encoded
    | EndsWith.Encoded
}

/**
 * A predicate over the objects of one type: property tests combined with and, or and not.
 *
 * @category models
 * @since 0.0.0
 */
export const ObjectFilter = ObjectFilterKind.mapMembers(() =>
  Tuple.make(
    LessThan,
    GreaterThan,
    LessThanOrEqual,
    GreaterThanOrEqual,
    Equals,
    OneOf,
    IsNull,
    Contains,
    ContainsText,
    StartsWith,
    EndsWith,
    And,
    Or,
    Not
  )
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("ObjectFilter", {
    description: "A predicate over the objects of one type: property tests combined with and, or and not."
  })
)

/**
 * Runtime type of {@link ObjectFilter}.
 *
 * @category models
 * @since 0.0.0
 */
export type ObjectFilter = typeof ObjectFilter.Type

/**
 * Companion namespace for {@link ObjectFilter}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ObjectFilter {
  /**
   * Encoded form of {@link ObjectFilter}, declared explicitly because the union is recursive.
   *
   * @category type-level
   * @since 0.0.0
   */
  export type Encoded = PropertyFilter.Encoded | And.Encoded | Or.Encoded | Not.Encoded
}
