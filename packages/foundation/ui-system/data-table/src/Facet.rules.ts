/**
 * The facets of held rows, pure: for one column, the rows the query's other conditions leave, then its values with how
 * many rows each would show and the blank rows, or its lowest and highest value. Every count goes through the
 * interpreter's own filter and search, so a count is what ticking the value shows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { Join } from "@beep/table-schema/Condition"
import type { FacetRequest } from "@beep/table-schema/Facet"
import { Facet, FacetValue } from "@beep/table-schema/Facet"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import { UnknownProperty } from "@beep/table-schema/FilterPolicy"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyByName, PropertySelector, PropertyType } from "@beep/table-schema/Property"
import { operandCodec, operandType } from "@beep/table-schema/PropertyBehavior"
import type { Refusal } from "@beep/table-schema/QueryRefused"
import type { TableQuery } from "@beep/table-schema/TableQuery"
import type { ScalarValue } from "@beep/table-schema/Value"

import { compileFilter } from "./Evaluate.rules.ts"
import type { HeldOptions } from "./Interpret.rules.ts"
import type { Metadata, PropertyReader } from "./Metadata.rules.ts"
import type { Scalar } from "./Order.rules.ts"
import { isBlank, isBlankFor, shownOrder, sortable } from "./Order.rules.ts"
import { conditionsOf, joinOf } from "./QueryEdit.rules.ts"
import { matchesSearch, wordsOf } from "./Search.rules.ts"

type ObjectFilter = FilterModel.ObjectFilter

const namesOf = (filter: ObjectFilter): ReadonlyArray<string> =>
  A.flatMap(
    FilterBehavior.selectorsOf(filter),
    PropertySelector.match({
      Property: ({ apiName }): ReadonlyArray<string> => A.of(apiName),
      StructField: ({ propertyApiName }) => A.of(propertyApiName),
      TitleProperty: () => A.empty(),
      PrimaryKeyProperty: () => A.empty()
    })
  )

// PROVISIONAL, not asked: the facet decisions leave out "this facet's own choice" without saying what a condition
// naming several properties is. It assumes only a condition every leaf of which is on the property is the property's
// own and is left out of its facet; a condition that mixes properties (an `Or` of a category and a quantity) stays,
// as one of the others.
/**
 * The query's conditions that are not on a property: every condition but those whose every leaf names it.
 *
 * @category getters
 */
export const withoutProperty: {
  /**
   * Data-last: the property first, for a pipe from the query.
   *
   * **Example** (Leave out the name's condition)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { withoutProperty } from "@inventory/data-table/Facet.rules"
   * import { withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = withConditions(TableQuery.empty, "And", [FilterBehavior.eq("name", "Bolt"), FilterBehavior.gt("quantity", 10)])
   * pipe(query, withoutProperty(PropertyApiName.make("name"))).length // => 1
   * ```
   */
  (property: PropertyApiName): (query: TableQuery) => ReadonlyArray<ObjectFilter>
  /**
   * Data-first: the query and the property.
   *
   * **Example** (A property with no condition keeps them all)
   *
   * ```ts
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { withoutProperty } from "@inventory/data-table/Facet.rules"
   * import { withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = withConditions(TableQuery.empty, "And", [FilterBehavior.eq("name", "Bolt"), FilterBehavior.gt("quantity", 10)])
   * withoutProperty(query, PropertyApiName.make("colour")).length // => 2
   * ```
   */
  (query: TableQuery, property: PropertyApiName): ReadonlyArray<ObjectFilter>
} = dual(2, (query: TableQuery, property: PropertyApiName): ReadonlyArray<ObjectFilter> =>
  A.filter(conditionsOf(query), (filter) => {
    const names = namesOf(filter)
    return !(A.isReadonlyArrayNonEmpty(names) && A.every(names, (name) => name === property))
  })
)

// Under "any" a facet entry counts the rows that would show if it were ticked and nothing else changed, and under
// "all" the rows the other conditions leave that hold the value, the facet's own choice left out, as
// the decision "a facet counts what ticking it shows" and, for "all",
// the decision "a facet counts the rows the other filters leave" say. Under "any" ticking a value adds it to
// the facet's own choice, which is one more alternative of the whole `Or`: the count is the rows any condition keeps,
// the facet's own ticks among them, plus those that hold the value. With no condition at all (under "all", none but the
// facet's own) it is the rows that hold the value.
/**
 * The filter whose rows one facet entry counts: under the "any" join every condition of the query or the entry's leaf;
 * under "all" the entry's leaf in place of the property's own conditions; the leaf alone when nothing else is there.
 *
 * @category getters
 */
export const facetScope: {
  /**
   * Data-last: the property and the entry's leaf first, for a pipe from the query.
   *
   * **Example** (Under "any" the entry is one more alternative)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as FilterModel from "@beep/table-schema/Filter"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { facetScope } from "@inventory/data-table/Facet.rules"
   * import { withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = withConditions(TableQuery.empty, "Or", [FilterBehavior.eq("name", "Bolt")])
   * const scope = pipe(query, facetScope(PropertyApiName.make("unit"), FilterBehavior.eq("unit", "EA")))
   * FilterModel.ObjectFilter.guards.Or(scope) // => true
   * ```
   */
  (property: PropertyApiName, leaf: ObjectFilter): (query: TableQuery) => ObjectFilter
  /**
   * Data-first: the query, the property and the entry's leaf.
   *
   * **Example** (With no other condition the leaf counts alone)
   *
   * ```ts
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { facetScope } from "@inventory/data-table/Facet.rules"
   *
   * const leaf = FilterBehavior.eq("unit", "EA")
   * facetScope(TableQuery.empty, PropertyApiName.make("unit"), leaf) // => leaf
   * ```
   */
  (query: TableQuery, property: PropertyApiName, leaf: ObjectFilter): ObjectFilter
} = dual(3, (query: TableQuery, property: PropertyApiName, leaf: ObjectFilter): ObjectFilter =>
  Join.match(joinOf(query), {
    Or: () => {
      const all = conditionsOf(query)
      return A.isReadonlyArrayEmpty(all) ? leaf : FilterBehavior.some(A.append(all, leaf))
    },
    And: () => {
      const others = withoutProperty(query, property)
      return A.isReadonlyArrayEmpty(others) ? leaf : FilterBehavior.every(A.append(others, leaf))
    }
  })
)

const readerOf: {
  (name: string): <Row>(metadata: Metadata<Row>) => O.Option<PropertyReader<Row, unknown>>
  <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>>
} = dual(2, <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(metadata.ordered, (reader) => reader.name === name)
)

// Every scalar a value holds: the value, or each element of a list.
const elementsOf = (value: unknown): ReadonlyArray<unknown> =>
  A.isArray(value) ? A.flatMap(value, elementsOf) : A.of(value)

type Counted<A> = Result.Result<A, A.NonEmptyReadonlyArray<Refusal>>

/**
 * Rows held in memory with what reads them: their metadata, and the person's language and searched columns; for a
 * facet, the filter every count is also kept within whatever the join (the other columns' relative ranges as days,
 * `withinFilter`), ANDed outside the chips so the facet still reads the chips' own tree.
 *
 * @category models
 */
export interface Held<Row> {
  readonly rows: ReadonlyArray<Row>
  readonly metadata: Metadata<Row>
  readonly options: HeldOptions<Row>
  readonly within?: ObjectFilter | undefined
}

// A facet's filter kept within the held rows' outside filter, when there is one.
const keptWithin: {
  (within: ObjectFilter | undefined): (filter: ObjectFilter) => ObjectFilter
  (filter: ObjectFilter, within: ObjectFilter | undefined): ObjectFilter
} = dual(2, (filter: ObjectFilter, within: ObjectFilter | undefined): ObjectFilter =>
  O.match(O.fromUndefinedOr(within), {
    onNone: () => filter,
    onSome: (outside) => FilterBehavior.every([filter, outside])
  })
)

// A column of no order: nothing is its own value, no two are equal, and every one keeps its place.
const unordered: Scalar = { is: () => false, order: Order.make<unknown>(() => 0), equals: () => false }

type ValuesRequest = Extract<FacetRequest, { readonly _tag: "Values" }>

// How many held rows a filter keeps, with the query's search.
const counter: {
  (query: TableQuery): <Row>(held: Held<Row>) => (filter: ObjectFilter) => Counted<number>
  <Row>(held: Held<Row>, query: TableQuery): (filter: ObjectFilter) => Counted<number>
} = dual(2, <Row>(held: Held<Row>, query: TableQuery): ((filter: ObjectFilter) => Counted<number>) => {
  const { rows, metadata, options, within } = held
  const searched = matchesSearch(wordsOf(query.search, options.locale), options.search, options.locale)
  return (filter: ObjectFilter): Counted<number> =>
    Result.map(compileFilter(keptWithin(filter, within), metadata, options.locale), (keep) =>
      A.reduce(rows, 0, (count, row) => (keep(row) && searched(row) ? count + 1 : count))
    )
})

const unknownProperty = (property: PropertyApiName): Counted<never> =>
  Result.fail(A.of(UnknownProperty.make({ property: PropertyByName.make({ apiName: property }), operator: "IsNull" })))

const collect = <A>(results: ReadonlyArray<Counted<A>>): Counted<ReadonlyArray<A>> => {
  const refused = A.flatten(A.getFailures(results))
  return A.isReadonlyArrayNonEmpty(refused) ? Result.fail(refused) : Result.succeed(A.getSuccesses(results))
}

/**
 * The values of one column with their counts: the codes its property declares (listed even at 0), then every other
 * value the held rows hold, at most `limit` of them, listed in the order the column sorts by (`shownOrder`: a code by the
 * words shown; a yes or no Yes first); and the blank rows. A list is
 * counted by its elements, so one row counts under each value it holds. Each count is the rows its entry's
 * {@link facetScope} keeps, through the interpreter's filter and the query's search; a refusal of the query's other
 * conditions is returned with every reason.
 *
 * @category getters
 */
export const facetValues: {
  /**
   * Data-last: the query and the request first, for a pipe from the held rows.
   *
   * **Example** (A limit cuts the list short)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { Facet, FacetRequest } from "@beep/table-schema/Facet"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { facetValues } from "@inventory/data-table/Facet.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * const rows = [
   *   { sku: "A", unit: "EA" },
   *   { sku: "B", unit: "BX" }
   * ]
   * const request = FacetRequest.cases.Values.make({ property: PropertyApiName.make("unit"), limit: 1 })
   * const facet = Result.flatMap(metadata, (found) =>
   *   pipe({ rows, metadata: found, options: { locale: readerTags.english, search: [] } }, facetValues(TableQuery.empty, request))
   * )
   * pipe(facet, Result.getSuccess, O.filter(Facet.guards.Values), O.map((found) => found.truncated)) // => O.some(true)
   * ```
   */
  (query: TableQuery, request: ValuesRequest): <Row>(held: Held<Row>) => Counted<Facet>
  /**
   * Data-first: the held rows, the query and the request.
   *
   * **Example** (Count each unit, in the order the column sorts)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { Facet, FacetRequest } from "@beep/table-schema/Facet"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { facetValues } from "@inventory/data-table/Facet.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * const rows = [
   *   { sku: "A", unit: "EA" },
   *   { sku: "B", unit: "EA" },
   *   { sku: "C", unit: "BX" }
   * ]
   * const request = FacetRequest.cases.Values.make({ property: PropertyApiName.make("unit") })
   * const facet = Result.flatMap(metadata, (found) =>
   *   facetValues({ rows, metadata: found, options: { locale: readerTags.english, search: [] } }, TableQuery.empty, request)
   * )
   * pipe(
   *   facet,
   *   Result.getSuccess,
   *   O.filter(Facet.guards.Values),
   *   O.map((found) => A.map(found.values, (value) => value.count))
   * ) // => O.some([1, 2])
   * ```
   */
  <Row>(held: Held<Row>, query: TableQuery, request: ValuesRequest): Counted<Facet>
} = dual(3, <Row>(held: Held<Row>, query: TableQuery, request: ValuesRequest): Counted<Facet> => {
  const { rows, metadata, options } = held
  const property = request.property
  return O.match(readerOf(metadata, property), {
    onNone: () => unknownProperty(property),
    onSome: (reader) => {
      const type = reader.definition.dataType
      const isList = PropertyType.guards.Array(type)
      // The facet's values, read through the column's order (or, for a column of no order, through `unordered`).
      const valuesWith = (own: Scalar) => {
        const blankOf = isBlankFor(own.is)
        const found = A.flatMap(rows, (row) =>
          O.match(reader.value(row), {
            onNone: A.empty<unknown>,
            onSome: (value) => A.filter(elementsOf(value), (element) => !blankOf(O.some(element)))
          })
        )
        // A yes or no lists Yes before No, as today's Items lists a flag's values; every other value in its own order.
        const valueOrder = PropertyType.guards.Boolean(type) ? Order.flip(own.order) : own.order
        const distinctFound = A.sort(A.dedupeWith(found, own.equals), valueOrder)
        const decode = S.decodeUnknownOption(operandCodec(type))
        // The codes the property lists, read as its values; none where it lists none.
        const declaredValues = O.match(reader.definition.options, {
          onNone: (): ReadonlyArray<unknown> => [],
          onSome: (declared) => A.flatMap(declared, (code) => O.toArray(decode(code)))
        })
        const candidates = A.appendAll(
          declaredValues,
          A.filter(distinctFound, (value) => !A.some(declaredValues, (code) => own.equals(code, value)))
        )
        const encode = S.encodeUnknownOption(operandCodec(type))
        // The values kept are listed in the order the column sorts by: a code by the words shown, a yes or no Yes first.
        const listOrder = PropertyType.guards.Boolean(type)
          ? valueOrder
          : shownOrder(own.order, property, type, options)
        const listed = A.flatMap(A.sort(A.take(candidates, request.limit), listOrder), (value) =>
          O.toArray(encode(value))
        )
        const count = counter(held, query)
        const leafOf = (value: ScalarValue): ObjectFilter =>
          isList ? FilterBehavior.contains(property, value) : FilterBehavior.eq(property, value)
        return Result.flatMap(
          collect(
            A.map(listed, (value) =>
              Result.map(count(facetScope(query, property, leafOf(value))), (counted) =>
                FacetValue.make({ value, count: counted })
              )
            )
          ),
          (values) =>
            Result.map(count(facetScope(query, property, FilterBehavior.isNull(property))), (blank) =>
              Facet.cases.Values.make({
                property,
                values,
                blank,
                held: A.filter(rows, (row) => (isList ? isBlank : blankOf)(reader.value(row))).length,
                distinct: distinctFound.length,
                truncated: candidates.length > request.limit
              })
            )
        )
      }
      return sortable(operandType(type), options.locale).pipe(
        O.match({ onNone: () => valuesWith(unordered), onSome: valuesWith })
      )
    }
  })
})

/**
 * The lowest and highest value of one column in the rows the query's other conditions leave (under the query's join,
 * with its search), its own values only; and how many of those rows are blank. None at both ends when every row is
 * blank.
 *
 * @category getters
 */
export const facetBounds: {
  /**
   * Data-last: the query and the property first, for a pipe from the held rows.
   *
   * **Example** (Every row blank: no ends)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { Facet } from "@beep/table-schema/Facet"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { facetBounds } from "@inventory/data-table/Facet.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * const rows = [
   *   { sku: "A", unit: "" },
   *   { sku: "B", unit: "" }
   * ]
   * const bounds = Result.flatMap(metadata, (found) =>
   *   pipe({ rows, metadata: found, options: { locale: readerTags.english, search: [] } }, facetBounds(TableQuery.empty, PropertyApiName.make("unit")))
   * )
   * pipe(bounds, Result.getSuccess, O.filter(Facet.guards.Bounds), O.map((found) => [found.blank, O.isNone(found.min)])) // => O.some([2, true])
   * ```
   */
  (query: TableQuery, property: PropertyApiName): <Row>(held: Held<Row>) => Counted<Facet>
  /**
   * Data-first: the held rows, the query and the property.
   *
   * **Example** (A column with values has both ends)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { Facet } from "@beep/table-schema/Facet"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { facetBounds } from "@inventory/data-table/Facet.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "unit" })
   * const rows = [
   *   { sku: "A", unit: "EA" },
   *   { sku: "B", unit: "BX" }
   * ]
   * const bounds = Result.flatMap(metadata, (found) =>
   *   facetBounds({ rows, metadata: found, options: { locale: readerTags.english, search: [] } }, TableQuery.empty, PropertyApiName.make("unit"))
   * )
   * pipe(bounds, Result.getSuccess, O.filter(Facet.guards.Bounds), O.map((found) => O.isSome(found.min) && O.isSome(found.max))) // => O.some(true)
   * ```
   */
  <Row>(held: Held<Row>, query: TableQuery, property: PropertyApiName): Counted<Facet>
} = dual(
  3,
  <Row>({ rows, metadata, options, within }: Held<Row>, query: TableQuery, property: PropertyApiName): Counted<Facet> =>
    O.match(readerOf(metadata, property), {
      onNone: () => unknownProperty(property),
      onSome: (reader) => {
        const type = reader.definition.dataType
        // Under "all" a range can show only rows the other conditions leave; under "any" a range ORed with them can
        // bring in any searched row, so its ends are the whole column's.
        const others = withoutProperty(query, property)
        const chips = Join.match(joinOf(query), {
          Or: () => O.none<ObjectFilter>(),
          And: () => (A.isReadonlyArrayEmpty(others) ? O.none<ObjectFilter>() : O.some(FilterBehavior.every(others)))
        })
        const scope = O.match(O.fromUndefinedOr(within), {
          onNone: () => chips,
          onSome: (outside) =>
            chips.pipe(O.match({ onNone: () => outside, onSome: (found) => keptWithin(found, outside) }), O.some)
        })
        const searched = matchesSearch(wordsOf(query.search, options.locale), options.search, options.locale)
        const keep = O.match(scope, {
          onNone: () => Result.succeed((_: Row): boolean => true),
          onSome: (filter) => compileFilter(filter, metadata, options.locale)
        })
        return Result.map(keep, (test) => {
          const kept = A.filter(rows, (row) => test(row) && searched(row))
          const scalar = sortable(operandType(type), options.locale)
          const is = O.match(scalar, { onNone: (): P.Predicate<unknown> => () => false, onSome: (found) => found.is })
          const values = A.flatMap(kept, (row) =>
            O.match(reader.value(row), {
              onNone: A.empty<unknown>,
              onSome: (value) => A.filter(elementsOf(value), (element) => !isBlankFor(is)(O.some(element)))
            })
          )
          const blank = A.filter(kept, (row) => isBlankFor(is)(reader.value(row))).length
          const encode = S.encodeUnknownOption(operandCodec(type))
          const end = (pick: (order: Order.Order<unknown>) => (values: A.NonEmptyReadonlyArray<unknown>) => unknown) =>
            pipe(
              O.all({ found: scalar, nonEmpty: A.isReadonlyArrayNonEmpty(values) ? O.some(values) : O.none() }),
              O.flatMap(({ found, nonEmpty }) => encode(pick(found.order)(nonEmpty)))
            )
          return Facet.cases.Bounds.make({
            property,
            min: end((order) => (found) => A.min(found, order)),
            max: end((order) => (found) => A.max(found, order)),
            blank
          })
        })
      }
    })
)
