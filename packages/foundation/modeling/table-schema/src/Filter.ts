/**
 * Comparison, membership, null tests and logical filters for table rows.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertySelector } from "./Property.ts"
import { RecursiveArraySizeHint } from "./RecursionHint.ts"
import { ScalarValue } from "./Value.ts"
import { $I } from "./internal/identity.ts"

// -----------------------------------------------------------------------------
// Literal domains
// -----------------------------------------------------------------------------

const comparandField = ScalarValue.annotateKey({ description: "Value the property is compared with." })

/**
 * Matches objects whose property is less than a value.
 *
 * @see {@link LessThan.Encoded} for the `Lt` record with `property` and `value`
 * @category models
 */
export class LessThan extends S.Opaque<LessThan, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Lt"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("LessThan", { description: "Matches objects whose property is less than a value." })
  )
) {}

export declare namespace LessThan {
  /**
   * `LessThan` on the wire.
   *
   * @see {@link LessThan} for the schema that checks the `Lt` record with `property` and `value`
   * @category models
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
 * @see {@link GreaterThan.Encoded} for the `Gt` record with `property` and `value`
 * @category models
 */
export class GreaterThan extends S.Opaque<GreaterThan, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Gt"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("GreaterThan", { description: "Matches objects whose property is greater than a value." })
  )
) {}

export declare namespace GreaterThan {
  /**
   * `GreaterThan` on the wire.
   *
   * @see {@link GreaterThan} for the schema that checks the `Gt` record with `property` and `value`
   * @category models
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
 * @see {@link LessThanOrEqual.Encoded} for the `Lte` record with `property` and `value`
 * @category models
 */
export class LessThanOrEqual extends S.Opaque<LessThanOrEqual, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Lte"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("LessThanOrEqual", {
      description: "Matches objects whose property is less than or equal to a value."
    })
  )
) {}

export declare namespace LessThanOrEqual {
  /**
   * `LessThanOrEqual` on the wire.
   *
   * @see {@link LessThanOrEqual} for the schema that checks the `Lte` record with `property` and `value`
   * @category models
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
 * @see {@link GreaterThanOrEqual.Encoded} for the `Gte` record with `property` and `value`
 * @category models
 */
export class GreaterThanOrEqual extends S.Opaque<GreaterThanOrEqual, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Gte"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("GreaterThanOrEqual", {
      description: "Matches objects whose property is greater than or equal to a value."
    })
  )
) {}

export declare namespace GreaterThanOrEqual {
  /**
   * `GreaterThanOrEqual` on the wire.
   *
   * @see {@link GreaterThanOrEqual} for the schema that checks the `Gte` record with `property` and `value`
   * @category models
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
 * @see {@link Equals.Encoded} for the `Eq` record with `property` and `value`
 * @category models
 */
export class Equals extends S.Opaque<Equals, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.tag("Eq"), property: PropertySelector, value: comparandField }).pipe(
    $I.annotate("Equals", { description: "Matches objects whose property equals a value." })
  )
) {}

export declare namespace Equals {
  /**
   * `Equals` on the wire.
   *
   * @see {@link Equals} for the schema that checks the `Eq` record with `property` and `value`
   * @category models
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
 * @see {@link OneOf.Encoded} for the `In` record with `property` and `value`
 * @category models
 */
export class OneOf extends S.Opaque<OneOf, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("In"),
    property: PropertySelector,
    value: S.Array(ScalarValue).annotateKey({ description: "Values of which the property must equal one." })
  }).pipe($I.annotate("OneOf", { description: "Matches objects whose property equals any of the listed values." }))
) {}

export declare namespace OneOf {
  /**
   * `OneOf` on the wire.
   *
   * @see {@link OneOf} for the schema that checks the `In` record with `property` and `value`
   * @category models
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
 * @see {@link IsNull.Encoded} for the `IsNull` record with `property` and `value`
 * @category models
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

export declare namespace IsNull {
  /**
   * `IsNull` on the wire.
   *
   * @see {@link IsNull} for the schema that checks the `IsNull` record with `property` and `value`
   * @category models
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
 * @see {@link Contains.Encoded} for the `Contains` record with `property` and `value`
 * @category models
 */
export class Contains extends S.Opaque<Contains, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Contains"),
    property: PropertySelector,
    value: ScalarValue.annotateKey({ description: "Value the array must contain." })
  }).pipe($I.annotate("Contains", { description: "Matches objects whose array property contains a value." }))
) {}

export declare namespace Contains {
  /**
   * `Contains` on the wire.
   *
   * @see {@link Contains} for the schema that checks the `Contains` record with `property` and `value`
   * @category models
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
 * @see {@link ContainsText.Encoded} for the `ContainsText` record with `property` and `value`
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

export declare namespace ContainsText {
  /**
   * `ContainsText` on the wire.
   *
   * @see {@link ContainsText} for the schema that checks the `ContainsText` record with `property` and `value`
   * @category models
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
 * @see {@link StartsWith.Encoded} for the `StartsWith` record with `property` and `value`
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

export declare namespace StartsWith {
  /**
   * `StartsWith` on the wire.
   *
   * @see {@link StartsWith} for the schema that checks the `StartsWith` record with `property` and `value`
   * @category models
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
 * @see {@link EndsWith.Encoded} for the `EndsWith` record with `property` and `value`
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

export declare namespace EndsWith {
  /**
   * `EndsWith` on the wire.
   *
   * @see {@link EndsWith} for the schema that checks the `EndsWith` record with `property` and `value`
   * @category models
   */
  export interface Encoded {
    readonly type: "EndsWith"
    readonly property: PropertySelector.Encoded
    readonly value: ScalarValue.Encoded
  }
}

const suspendedObjectFilter = S.suspend(
  (): S.Codec<PropertyFilter | And | Or | Not, ObjectFilter.Encoded> => ObjectFilter
)

/**
 * Matches objects that satisfy every listed filter.
 *
 * **Details**
 *
 * Each entry in `filters` is an {@link ObjectFilter}, so a conjunction can contain other conjunctions.
 *
 * @see {@link And.Encoded} for the `And` record with `filters`
 * @category models
 */
export class And extends S.Opaque<And, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("And"),
    filters: S.Array(suspendedObjectFilter)
      .check(RecursiveArraySizeHint)
      .annotateKey({ description: "Filters that must all match." })
  }).pipe($I.annotate("And", { description: "Matches objects that satisfy every listed filter." }))
) {}

export declare namespace And {
  /**
   * `And` on the wire.
   *
   * @see {@link And} for the schema that checks the `And` record with `filters`
   * @category models
   */
  export interface Encoded {
    readonly type: "And"
    readonly filters: ReadonlyArray<ObjectFilter.Encoded>
  }
}

/**
 * Matches objects that satisfy at least one of the listed filters.
 *
 * @see {@link Or.Encoded} for the `Or` record with `filters`
 * @category models
 */
export class Or extends S.Opaque<Or, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Or"),
    filters: S.Array(suspendedObjectFilter)
      .check(RecursiveArraySizeHint)
      .annotateKey({ description: "Filters of which one must match." })
  }).pipe($I.annotate("Or", { description: "Matches objects that satisfy at least one of the listed filters." }))
) {}

export declare namespace Or {
  /**
   * `Or` on the wire.
   *
   * @see {@link Or} for the schema that checks the `Or` record with `filters`
   * @category models
   */
  export interface Encoded {
    readonly type: "Or"
    readonly filters: ReadonlyArray<ObjectFilter.Encoded>
  }
}

/**
 * Matches objects that do not satisfy a filter.
 *
 * @see {@link Not.Encoded} for the `Not` record with `filter`
 * @category models
 */
export class Not extends S.Opaque<Not, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Not"),
    filter: suspendedObjectFilter.annotateKey({ description: "Filter that must not match." })
  }).pipe($I.annotate("Not", { description: "Matches objects that do not satisfy a filter." }))
) {}

export declare namespace Not {
  /**
   * `Not` on the wire.
   *
   * @see {@link Not} for the schema that checks the `Not` record with `filter`
   * @category models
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
 * A filter that tests exactly one property of an object.
 *
 * **Details**
 *
 * A filter that tests exactly one property: every {@link ObjectFilter} case except the logical combinators.
 *
 * **Example** (Read the property a leaf filter tests)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 * import { PropertyByName } from "@beep/table-schema/Property"
 * import { And, GreaterThan, PropertyFilter } from "@beep/table-schema/Filter"
 *
 * const older = GreaterThan.make({ property: PropertyByName.make({ apiName: PropertyApiName.make("age") }), value: 21 })
 * const isLeaf = S.is(PropertyFilter)
 * const facts = [isLeaf(older), isLeaf(And.make({ filters: [older] })), older.property.type, PropertyFilter.discriminants.length]
 * facts // => [true, false, "Property", 11]
 * ```
 *
 * @see {@link PropertyFilter.Encoded} for the input alternatives including `LessThan.Encoded` and `GreaterThan.Encoded`
 * @category models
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

export type PropertyFilter = typeof PropertyFilter.Type

export declare namespace PropertyFilter {
  /**
   * `PropertyFilter` on the wire.
   *
   * @see {@link PropertyFilter} for the schema that distinguishes the cases including `LessThan.Encoded` and `GreaterThan.Encoded`
   * @category models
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
 * **Details**
 *
 * Combine {@link PropertyFilter} tests with {@link And}, {@link Or} and {@link Not}.
 *
 * @see {@link ObjectFilter.Encoded} for the input alternatives including `PropertyFilter.Encoded` and `And.Encoded`
 * @category models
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

export type ObjectFilter = typeof ObjectFilter.Type

export declare namespace ObjectFilter {
  /**
   * `ObjectFilter` on the wire.
   *
   * @see {@link ObjectFilter} for the schema that distinguishes the cases including `PropertyFilter.Encoded` and `And.Encoded`
   * @category models
   */
  export type Encoded = PropertyFilter.Encoded | And.Encoded | Or.Encoded | Not.Encoded
}
