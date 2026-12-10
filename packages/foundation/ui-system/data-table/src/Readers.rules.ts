/**
 * The small readings the table's rules share: a property's reader by its name, the refusal of a property the row does
 * not have, the refusals of several readings gathered, a sibling's text, and the property a filter names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type * as Filter from "@beep/table-schema/Filter"
import { UnknownProperty } from "@beep/table-schema/FilterPolicy"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyByName, PropertySelector } from "@beep/table-schema/Property"
import type { Refusal } from "@beep/table-schema/QueryRefused"

import type { Metadata, PropertyReader } from "./Metadata.rules.ts"

/**
 * The reader of the property named `name`, or none when the row has no such property.
 *
 * **Example** (A column the row does not have has no reader)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { Metadata } from "@inventory/data-table/Metadata.rules"
 * import { readerOf } from "@inventory/data-table/Readers.rules"
 * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
 *
 * const Item = S.Struct({ sku: S.String, unit: S.String })
 * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
 * Result.map(metadata, (found) => O.isNone(readerOf(found, "colour"))) // => Result.succeed(true)
 * ```
 *
 * @category getters
 */
export const readerOf: {
  /**
   * Data-last: the property's name first, for a pipe from the metadata.
   *
   * **Example** (Read the unit's reader)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { readerOf } from "@inventory/data-table/Readers.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * Result.map(metadata, (found) => pipe(found, readerOf("unit"), O.map((reader) => reader.name))) // => Result.succeed(O.some("unit"))
   * ```
   */
  (name: string): <Row>(metadata: Metadata<Row>) => O.Option<PropertyReader<Row, unknown>>
  /**
   * Data-first: the metadata and the property's name.
   *
   * **Example** (Read the key's reader)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { readerOf } from "@inventory/data-table/Readers.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * Result.map(metadata, (found) => O.isSome(readerOf(found, "sku"))) // => Result.succeed(true)
   * ```
   */
  <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>>
} = dual(2, <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(metadata.ordered, (reader) => reader.name === name)
)

/**
 * The refusal of a property the row does not have.
 *
 * **Example** (One refusal naming the property)
 *
 * ```ts
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 * import { unknownProperty } from "@inventory/data-table/Readers.rules"
 *
 * unknownProperty(PropertyApiName.make("colour")).length // => 1
 * ```
 *
 * @category constructors
 */
export const unknownProperty = (property: PropertyApiName): A.NonEmptyReadonlyArray<Refusal> =>
  A.of(UnknownProperty.make({ property: PropertyByName.make({ apiName: property }), operator: "IsNull" }))

/**
 * Every reading's value, or every refusal of the readings that were refused.
 *
 * **Example** (Readings that all succeed are gathered)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { collect } from "@inventory/data-table/Readers.rules"
 *
 * collect([Result.succeed(1), Result.succeed(2)]) // => Result.succeed([1, 2])
 * ```
 *
 * @category combinators
 */
export const collect = <A>(
  results: ReadonlyArray<Result.Result<A, A.NonEmptyReadonlyArray<Refusal>>>
): Result.Result<ReadonlyArray<A>, A.NonEmptyReadonlyArray<Refusal>> => {
  const refused = A.flatten(A.getFailures(results))
  return A.isReadonlyArrayNonEmpty(refused) ? Result.fail(refused) : Result.succeed(A.getSuccesses(results))
}

/**
 * A sibling's text, as a format reads a unit: a present text that is not empty.
 *
 * **Example** (An empty text is no unit)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { textOf } from "@inventory/data-table/Readers.rules"
 *
 * textOf(O.some("")) // => O.none()
 * ```
 *
 * @category getters
 */
export const textOf = (value: O.Option<unknown>): O.Option<string> =>
  O.flatMap(value, (found) => (P.isString(found) ? O.liftPredicate(found, Str.isNonEmpty) : O.none()))

/**
 * The property a filter names by its name, or none for the title or the key.
 *
 * **Example** (A filter on a named property)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 * import { PropertyByName } from "@beep/table-schema/Property"
 * import { filterPropertyName } from "@inventory/data-table/Readers.rules"
 *
 * filterPropertyName({ property: PropertyByName.make({ apiName: PropertyApiName.make("unit") }) }) // => O.some("unit")
 * ```
 *
 * @category getters
 */
export const filterPropertyName = (filter: Pick<Filter.PropertyFilter, "property">): O.Option<PropertyApiName> =>
  PropertySelector.matchOrElse(filter.property, { Property: ({ apiName }) => O.some(apiName) }, () => O.none())
