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

import { $I } from "../../internal/identity.ts"
import { PropertyTypeKind } from "../DataType/DataType.values.ts"
import { PropertyApiName } from "../Identifier/Identifier.model.ts"
import type { PropertyDefinition } from "../Property/Property.model.ts"
import type { PropertyOrdering } from "./Ordering.model.ts"

// PROVISIONAL R12, not asked: the port has no ordering policy, and no decision says which types sort. It assumes a
// list or a group of fields has no one order of its own, as `allowedGroupings` gives them no grouping either
// (decisions/2026-12-04-no-grouping-by-a-list-column.md decides grouping only), and that every scalar type sorts.
/**
 * Whether a sort may key on each property type, keyed by type tag.
 *
 * **Example** (Ask whether two types sort)
 *
 * ```ts import.meta.vitest name="Ask whether two types sort"
 * import { orderable } from "./index.ts"
 *
 * const verdicts = [orderable.Decimal, orderable.Array]
 * verdicts // => [true, false]
 * ```
 *
 * @category policies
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
} as const satisfies { readonly [K in PropertyTypeKind]: boolean }

const OrderingViolationKind = LiteralKit(["UnknownSortProperty", "NotOrderable"])

/**
 * A sort keys on a property that the object type does not declare.
 *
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

/**
 * Companion namespace for {@link UnknownSortProperty}.
 *
 * @category type-level
 */
export declare namespace UnknownSortProperty {
  /**
   * Encoded form of {@link UnknownSortProperty}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly type: "UnknownSortProperty"
    readonly property: PropertyApiName.Encoded
  }
}

/**
 * A sort keys on a property whose type has no order: a list or a group of fields.
 *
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

/**
 * Companion namespace for {@link NotOrderable}.
 *
 * @category type-level
 */
export declare namespace NotOrderable {
  /**
   * Encoded form of {@link NotOrderable}.
   *
   * @category type-level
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

/**
 * Runtime type of {@link OrderingViolation}.
 *
 * @category models
 */
export type OrderingViolation = typeof OrderingViolation.Type

/**
 * Companion namespace for {@link OrderingViolation}.
 *
 * @category type-level
 */
export declare namespace OrderingViolation {
  /**
   * Encoded form of {@link OrderingViolation}.
   *
   * @category type-level
   */
  export type Encoded = UnknownSortProperty.Encoded | NotOrderable.Encoded
}

type PropertyTable = Readonly<Record<PropertyApiName, PropertyDefinition>>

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
 * **Example** (Refuse a sort on a list)
 *
 * ```ts import.meta.vitest name="Refuse a sort on a list"
 * import * as A from "effect/Array"
 * import { StringType } from "../DataType/index.ts"
 * import { PropertyApiName } from "../Identifier/index.ts"
 * import { ArrayType, PropertyDefinition } from "../Property/index.ts"
 * import { PropertyOrdering, checkOrdering } from "./index.ts"
 *
 * const tags = PropertyApiName.make("tags")
 * const list = ArrayType.make({ elementType: StringType.make({}) })
 * const properties = { [tags]: PropertyDefinition.make({ dataType: list }) }
 * const found = checkOrdering([PropertyOrdering.make({ property: tags })], properties)
 * A.map(found, (violation) => violation.type) // => ["NotOrderable"]
 * ```
 *
 * @category validation
 */
export const checkOrdering: {
  (properties: PropertyTable): (orderBy: ReadonlyArray<PropertyOrdering>) => ReadonlyArray<OrderingViolation>
  (orderBy: ReadonlyArray<PropertyOrdering>, properties: PropertyTable): ReadonlyArray<OrderingViolation>
} = dual(
  2,
  (orderBy: ReadonlyArray<PropertyOrdering>, properties: PropertyTable): ReadonlyArray<OrderingViolation> =>
    A.flatMap(orderBy, checkKey(properties))
)
