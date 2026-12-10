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

import type { Metadata, PropertyReader } from "./Metadata.ts"

/**
 * The reader of the property named `name`, or none when the row has no such property.
 *
 * @category rules
 */
export const readerOf: {
  (name: string): <Row>(metadata: Metadata<Row>) => O.Option<PropertyReader<Row, unknown>>
  <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>>
} = dual(2, <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(metadata.ordered, (reader) => reader.name === name)
)

/**
 * The refusal of a property the row does not have.
 *
 * @category rules
 */
export const unknownProperty = (property: PropertyApiName): A.NonEmptyReadonlyArray<Refusal> =>
  A.of(UnknownProperty.make({ property: PropertyByName.make({ apiName: property }), operator: "IsNull" }))

/**
 * Every reading's value, or every refusal of the readings that were refused.
 *
 * @category rules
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
 * @category rules
 */
export const textOf = (value: O.Option<unknown>): O.Option<string> =>
  O.flatMap(value, (found) => (P.isString(found) ? O.liftPredicate(found, Str.isNonEmpty) : O.none()))

/**
 * The property a filter names by its name, or none for the title or the key.
 *
 * @category rules
 */
export const filterPropertyName = (filter: Filter.PropertyFilter): O.Option<PropertyApiName> =>
  PropertySelector.matchOrElse(filter.property, { Property: ({ apiName }) => O.some(apiName) }, () => O.none())
