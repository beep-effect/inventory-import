/**
 * Which property types a sort may key on, and the check of an ordering against an object type.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyTypeKind } from "./DataTypeValues.ts"
import { PropertyApiName } from "./Identifier.ts"
import type { PropertyOrdering } from "./Ordering.ts"
import type { PropertyDefinition } from "./Property.ts"
import { $I } from "./internal/identity.ts"

// Every type that holds one value sorts; a list and a group of fields do not, as today's Items offers no sort on them
// (decision a-list-column-does-not-sort), and their heading stays a plain label. The port has no ordering policy of
// its own; this is the table's.
/**
 * Whether a sort may key on each property type, keyed by type tag.
 *
 * **Example** (Ask whether two types sort)
 *
 * ```ts
 * import { orderable } from "@beep/table-schema/OrderingPolicy"
 *
 * const verdicts = [orderable.Decimal, orderable.Array]
 * verdicts // => [true, false]
 * ```
 *
 * @category constants
 */
export const orderable = {
  Boolean: true,
  Byte: true,
  Short: true,
  Integer: true,
  Long: true,
  Float: true,
  Double: true,
  Decimal: true,
  String: true,
  Date: true,
  Timestamp: true,

  Array: false,
  Struct: false
} as const satisfies R.ReadonlyRecord<PropertyTypeKind, boolean>

const OrderingViolationKind = LiteralKit(["UnknownSortProperty", "NotOrderable"])

/**
 * A sort keys on a property that the object type does not declare.
 *
 * @see {@link UnknownSortProperty.Encoded} for the `UnknownSortProperty` record with `property`
 * @category models
 */
export class UnknownSortProperty extends S.Opaque<UnknownSortProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("UnknownSortProperty"),
    property: PropertyApiName.annotateKey({ description: "Property the sort names." })
  }).pipe(
    $I.annotate("UnknownSortProperty", {
      description: "A sort keys on a property that the object type does not declare."
    })
  )
) {}

export declare namespace UnknownSortProperty {
  /**
   * `UnknownSortProperty` on the wire.
   *
   * @see {@link UnknownSortProperty} for the schema that checks the `UnknownSortProperty` record with `property`
   * @category models
   */
  export interface Encoded {
    readonly type: "UnknownSortProperty"
    readonly property: PropertyApiName.Encoded
  }
}

/**
 * A sort keys on a property whose type has no order: a list or a group of fields.
 *
 * **Details**
 *
 * {@link orderable} records which property types support sorting.
 *
 * @see {@link NotOrderable.Encoded} for the `NotOrderable` record with `property` and `propertyType`
 * @category models
 */
export class NotOrderable extends S.Opaque<NotOrderable, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("NotOrderable"),
    property: PropertyApiName.annotateKey({ description: "Property the sort names." }),
    propertyType: PropertyTypeKind.annotateKey({ description: "Type tag of that property." })
  }).pipe(
    $I.annotate("NotOrderable", {
      description: "A sort keys on a property whose type has no order: a list or a group of fields."
    })
  )
) {}

export declare namespace NotOrderable {
  /**
   * `NotOrderable` on the wire.
   *
   * @see {@link NotOrderable} for the schema that checks the `NotOrderable` record with `property` and `propertyType`
   * @category models
   */
  export interface Encoded {
    readonly type: "NotOrderable"
    readonly property: PropertyApiName.Encoded
    readonly propertyType: PropertyTypeKind.Encoded
  }
}

/**
 * One way an ordering can disagree with the object type it is meant for.
 *
 * **Details**
 *
 * {@link checkOrdering} reports an unknown key ({@link UnknownSortProperty}) or a property whose type has no order ({@link NotOrderable}).
 *
 * @see {@link OrderingViolation.Encoded} for the input alternatives `UnknownSortProperty.Encoded` and `NotOrderable.Encoded`
 * @category models
 */
export const OrderingViolation = OrderingViolationKind.mapMembers(() =>
  Tuple.make(UnknownSortProperty, NotOrderable)
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("OrderingViolation", {
    description: "One way an ordering can disagree with the object type it is meant for."
  })
)

export type OrderingViolation = typeof OrderingViolation.Type

export declare namespace OrderingViolation {
  /**
   * `OrderingViolation` on the wire.
   *
   * @see {@link OrderingViolation} for the schema that distinguishes the cases `UnknownSortProperty.Encoded` and `NotOrderable.Encoded`
   * @category models
   */
  export type Encoded = UnknownSortProperty.Encoded | NotOrderable.Encoded
}

type PropertyTable = R.ReadonlyRecord<PropertyApiName, PropertyDefinition>

const checkKey =
  (properties: PropertyTable) =>
  (key: PropertyOrdering): ReadonlyArray<OrderingViolation> =>
    O.match(R.get(properties, key.property), {
      onNone: () => A.of(UnknownSortProperty.make({ property: key.property })),
      onSome: ({ dataType }) =>
        orderable[dataType.type]
          ? A.empty()
          : A.of(NotOrderable.make({ property: key.property, propertyType: dataType.type }))
    })

/**
 * Checks an ordering against the properties of an object type and returns every violation, key by key.
 *
 * @category getters
 */
export const checkOrdering: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Refuse a sort on an undeclared property, in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as R from "effect/Record"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { checkOrdering } from "@beep/table-schema/OrderingPolicy"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   *
   * const name = PropertyApiName.make("name")
   * const properties = R.singleton(name, PropertyDefinition.make({ dataType: StringType.make({}) }))
   * const orderBy = [PropertyOrdering.make({ property: name }), PropertyOrdering.make({ property: PropertyApiName.make("age") })]
   * const found = pipe(orderBy, checkOrdering(properties))
   * A.map(found, (violation) => violation.type) // => ["UnknownSortProperty"]
   * ```
   */
  (properties: PropertyTable): (orderBy: ReadonlyArray<PropertyOrdering>) => ReadonlyArray<OrderingViolation>
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Refuse a sort on a list)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as R from "effect/Record"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ArrayType, PropertyDefinition } from "@beep/table-schema/Property"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { checkOrdering } from "@beep/table-schema/OrderingPolicy"
   *
   * const tags = PropertyApiName.make("tags")
   * const list = ArrayType.make({ elementType: StringType.make({}) })
   * const properties = R.singleton(tags, PropertyDefinition.make({ dataType: list }))
   * const found = checkOrdering([PropertyOrdering.make({ property: tags })], properties)
   * A.map(found, (violation) => violation.type) // => ["NotOrderable"]
   * ```
   */
  (orderBy: ReadonlyArray<PropertyOrdering>, properties: PropertyTable): ReadonlyArray<OrderingViolation>
} = dual(2, (orderBy: ReadonlyArray<PropertyOrdering>, properties: PropertyTable): ReadonlyArray<OrderingViolation> =>
  A.flatMap(orderBy, checkKey(properties))
)
