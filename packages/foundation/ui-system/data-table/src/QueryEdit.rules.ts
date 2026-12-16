/**
 * The edits of a table's query, pure: conditions read from the port's tree and written back to it, a quick facet's
 * ticks, the sort keys a heading sets, the search box's words and the toolbar's Reset. Each takes a query and gives
 * the next one; the atom of the query is set with them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { readerTags } from "@beep/locale/LocaleTag"
import type { ConditionKind, ConditionOperator, Join } from "@beep/table-schema/Condition"
import {
  Condition,
  NoValueOperator,
  OneValueOperator,
  SeveralValueOperator,
  TwoValueOperator
} from "@beep/table-schema/Condition"
import { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { FacetChoice } from "@beep/table-schema/Facet"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { FilterInput } from "@beep/table-schema/Offers"
import type { SortDirection } from "@beep/table-schema/Ordering"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import type { PropertyDefinition } from "@beep/table-schema/Property"
import { PropertyType } from "@beep/table-schema/Property"
import { operandCodec, operandType } from "@beep/table-schema/PropertyBehavior"
import type { RelativeRange } from "@beep/table-schema/RelativeRange"
import { WithinRange } from "@beep/table-schema/RelativeRange"
import { TableQuery } from "@beep/table-schema/TableQuery"
import type { ScalarValue } from "@beep/table-schema/Value"
import { getSomesStruct } from "@beep/utils/Option"

import { daysOfInstantFilter, instantFilterOfDays } from "./DayOnInstant.rules.ts"
import type { PropertyDescription } from "./Metadata.rules.ts"
import { sortable } from "./Order.rules.ts"
import { operatorOrder } from "./QueryEdit.data.ts"
import { filterPropertyName } from "./Readers.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { isBlankText, readTrimmed } from "./Text.rules.ts"

type ObjectFilter = FilterModel.ObjectFilter
type PropertyTable = R.ReadonlyRecord<PropertyApiName, PropertyDefinition>

const withParts: {
  (parts: {
    readonly where?: O.Option<ObjectFilter>
    readonly orderBy?: ReadonlyArray<PropertyOrdering>
    readonly search?: string
    readonly within?: ReadonlyArray<WithinRange>
  }): (query: TableQuery) => TableQuery
  (
    query: TableQuery,
    parts: {
      readonly where?: O.Option<ObjectFilter>
      readonly orderBy?: ReadonlyArray<PropertyOrdering>
      readonly search?: string
      readonly within?: ReadonlyArray<WithinRange>
    }
  ): TableQuery
} = dual(
  2,
  (
    query: TableQuery,
    parts: {
      readonly where?: O.Option<ObjectFilter>
      readonly orderBy?: ReadonlyArray<PropertyOrdering>
      readonly search?: string
      readonly within?: ReadonlyArray<WithinRange>
    }
  ): TableQuery =>
    // The parts given laid over the query; a part left out keeps the query's.
    TableQuery.make(
      Struct.assign(
        query,
        getSomesStruct({
          where: O.fromNullishOr(parts.where),
          orderBy: O.fromNullishOr(parts.orderBy),
          search: O.fromNullishOr(parts.search),
          within: O.fromNullishOr(parts.within)
        })
      )
    )
)

// -----------------------------------------------------------------------------
// A condition and the tree
// -----------------------------------------------------------------------------

const between: {
  (from: ScalarValue, to: ScalarValue): (property: PropertyApiName) => ObjectFilter
  (property: PropertyApiName, from: ScalarValue, to: ScalarValue): ObjectFilter
} = dual(3, (property: PropertyApiName, from: ScalarValue, to: ScalarValue): ObjectFilter =>
  FilterBehavior.every([FilterBehavior.gte(property, from), FilterBehavior.lte(property, to)])
)

const oneValue: R.ReadonlyRecord<OneValueOperator, (property: PropertyApiName, value: ScalarValue) => ObjectFilter> = {
  Is: FilterBehavior.eq,
  IsNot: FilterBehavior.ne,
  Contains: FilterBehavior.containsText,
  DoesNotContain: (property, value) => FilterBehavior.not(FilterBehavior.containsText(property, value)),
  StartsWith: FilterBehavior.startsWith,
  EndsWith: FilterBehavior.endsWith,
  Lt: FilterBehavior.lt,
  Lte: FilterBehavior.lte,
  Gt: FilterBehavior.gt,
  Gte: FilterBehavior.gte
}

// A list holds any of the values: one `Contains`, or an `Or` of them.
const hasAny: {
  (values: A.NonEmptyReadonlyArray<ScalarValue>): (property: PropertyApiName) => ObjectFilter
  (property: PropertyApiName, values: A.NonEmptyReadonlyArray<ScalarValue>): ObjectFilter
} = dual(2, (property: PropertyApiName, values: A.NonEmptyReadonlyArray<ScalarValue>): ObjectFilter =>
  values.length === 1
    ? FilterBehavior.contains(property, A.headNonEmpty(values))
    : FilterBehavior.some(A.map(values, (value) => FilterBehavior.contains(property, value)))
)

/**
 * The port's filter a condition writes: "is" an `Eq`, "is not" a `Not` of one, "contains" a `ContainsText` and "does
 * not contain" a `Not` of one, the four bounds their leaves, "is between" an `And` of `Gte` and `Lte`, "is any of" an
 * `In` and "is none of" a `Not` of one, a list's "has any of" a `Contains` (an `Or` of them for several), "has all of"
 * an `And` of them and "has none of" a `Not` of the first, "is empty" an `IsNull` and "is not empty" an
 * `IsNull(false)`. A negation keeps a row whose value is blank (decision is-not-keeps-a-row-with-a-blank). A condition
 * holds exactly the values its operator takes, so every one writes a filter.
 *
 * @category converting
 */
export const toFilter: (condition: Condition) => ObjectFilter = Condition.match({
  None: ({ property, operator }) =>
    NoValueOperator.match(operator, {
      IsNotSet: () => FilterBehavior.isNull(property),
      IsSet: () => FilterBehavior.isNotNull(property)
    }),
  One: ({ property, operator, value }) => oneValue[operator](property, value),
  Two: ({ property, from, to }) => between(property, from, to),
  Several: ({ property, operator, values }) =>
    SeveralValueOperator.match(operator, {
      IsAnyOf: () => FilterBehavior.oneOf(property, values),
      IsNoneOf: () => FilterBehavior.not(FilterBehavior.oneOf(property, values)),
      HasAnyOf: () => hasAny(property, values),
      HasAllOf: () => FilterBehavior.every(A.map(values, (value) => FilterBehavior.contains(property, value))),
      HasNoneOf: () => FilterBehavior.not(hasAny(property, values))
    })
})

const one: {
  (operator: OneValueOperator, value: ScalarValue): (filter: FilterModel.PropertyFilter) => O.Option<Condition>
  (filter: FilterModel.PropertyFilter, operator: OneValueOperator, value: ScalarValue): O.Option<Condition>
} = dual(3, (filter: FilterModel.PropertyFilter, operator: OneValueOperator, value: ScalarValue): O.Option<Condition> =>
  O.map(filterPropertyName(filter), (property) => Condition.cases.One.make({ property, operator, value }))
)

const several: {
  (
    operator: SeveralValueOperator,
    values: ReadonlyArray<ScalarValue>
  ): (filter: FilterModel.PropertyFilter) => O.Option<Condition>
  (
    filter: FilterModel.PropertyFilter,
    operator: SeveralValueOperator,
    values: ReadonlyArray<ScalarValue>
  ): O.Option<Condition>
} = dual(
  3,
  (
    filter: FilterModel.PropertyFilter,
    operator: SeveralValueOperator,
    values: ReadonlyArray<ScalarValue>
  ): O.Option<Condition> =>
    A.isReadonlyArrayNonEmpty(values)
      ? O.map(filterPropertyName(filter), (property) => Condition.cases.Several.make({ property, operator, values }))
      : O.none()
)

const isGte = FilterModel.ObjectFilter.guards.Gte
const isLte = FilterModel.ObjectFilter.guards.Lte
const isIn = FilterModel.ObjectFilter.guards.In
const isEq = FilterModel.ObjectFilter.guards.Eq
const isContainsText = FilterModel.ObjectFilter.guards.ContainsText
const isContains = FilterModel.ObjectFilter.guards.Contains

// A list's "has any of" as written: one `Contains`, or an `Or` of two or more on the same property; its first leaf
// (for the property) and every value.
const contained = (
  filter: ObjectFilter
): O.Option<{ readonly leaf: FilterModel.PropertyFilter; readonly values: A.NonEmptyReadonlyArray<ScalarValue> }> => {
  if (isContains(filter)) {
    return O.some({ leaf: filter, values: A.of(filter.value) })
  }
  return FilterModel.ObjectFilter.guards.Or(filter) ? containsAll(filter.filters, 2) : O.none()
}

// At least `least` `Contains` leaves on one property, each naming it, and nothing else: an `Or` needs two (one value
// is a bare `Contains`), an `And` one ("has all of" one value is an `And` of one). A leaf on a field of a group of
// fields names no property, so a tree that holds one is no list condition (read as one, it would be dropped).
const containsAll: {
  (
    least: number
  ): (
    filters: ReadonlyArray<ObjectFilter>
  ) => O.Option<{ readonly leaf: FilterModel.PropertyFilter; readonly values: A.NonEmptyReadonlyArray<ScalarValue> }>
  (
    filters: ReadonlyArray<ObjectFilter>,
    least: number
  ): O.Option<{ readonly leaf: FilterModel.PropertyFilter; readonly values: A.NonEmptyReadonlyArray<ScalarValue> }>
} = dual(
  2,
  (
    filters: ReadonlyArray<ObjectFilter>,
    least: number
  ): O.Option<{ readonly leaf: FilterModel.PropertyFilter; readonly values: A.NonEmptyReadonlyArray<ScalarValue> }> => {
    const leaves = A.filter(filters, isContains)
    const named = A.flatMap(leaves, (leaf) => O.toArray(filterPropertyName(leaf)))
    const names = A.dedupe(named)
    const values = A.map(leaves, (leaf) => leaf.value)
    return filters.length >= least &&
      leaves.length === filters.length &&
      named.length === leaves.length &&
      names.length === 1
      ? O.flatMap(A.head(leaves), (leaf) => (A.isReadonlyArrayNonEmpty(values) ? O.some({ leaf, values }) : O.none()))
      : O.none()
  }
)

/**
 * The condition a filter is, read back: the exact inverse of {@link toFilter}. None for a shape no condition writes (a
 * field of a struct, a nest, an `Or` of different properties): a menu shows it in general words and offers only
 * Remove.
 *
 * @category converting
 */
export const fromFilter: {
  /**
   * Data-last: the properties first, for reading each chip's filter.
   *
   * **Example** (An empty-value filter reads back as "is empty")
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { fromFilter } from "@inventory/data-table/QueryEdit.rules"
   *
   * O.map(pipe(FilterBehavior.isNull("note"), fromFilter({})), (condition) => condition.operator) // => O.some("IsNotSet")
   * ```
   */
  (properties: PropertyTable): (filter: ObjectFilter) => O.Option<Condition>
  /**
   * Data-first: the filter and the properties.
   *
   * **Example** (An equality reads back as "is")
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { fromFilter } from "@inventory/data-table/QueryEdit.rules"
   *
   * O.map(fromFilter(FilterBehavior.eq("name", "Bolt"), {}), (condition) => condition.operator) // => O.some("Is")
   * ```
   */
  (filter: ObjectFilter, properties: PropertyTable): O.Option<Condition>
} = dual(2, (filter: ObjectFilter, _properties: PropertyTable): O.Option<Condition> =>
  FilterModel.ObjectFilter.matchOrElse(
    filter,
    {
      ContainsText: (found) => one(found, "Contains", found.value),
      StartsWith: (found) => one(found, "StartsWith", found.value),
      EndsWith: (found) => one(found, "EndsWith", found.value),
      In: (found) => several(found, "IsAnyOf", found.value),
      Lt: (found) => one(found, "Lt", found.value),
      Lte: (found) => one(found, "Lte", found.value),
      Gt: (found) => one(found, "Gt", found.value),
      Gte: (found) => one(found, "Gte", found.value),
      Eq: (found) => one(found, "Is", found.value),
      Contains: (found) => several(found, "HasAnyOf", A.of(found.value)),
      IsNull: (found) =>
        O.map(filterPropertyName(found), (property) =>
          Condition.cases.None.make({ property, operator: found.value ? "IsNotSet" : "IsSet" })
        ),
      Or: (found) => O.flatMap(contained(found), ({ leaf, values }) => several(leaf, "HasAnyOf", values)),
      Not: ({ filter: inner }) =>
        isIn(inner)
          ? several(inner, "IsNoneOf", inner.value)
          : isEq(inner)
            ? one(inner, "IsNot", inner.value)
            : isContainsText(inner)
              ? one(inner, "DoesNotContain", inner.value)
              : O.flatMap(contained(inner), ({ leaf, values }) => several(leaf, "HasNoneOf", values)),
      And: ({ filters }) =>
        containsAll(filters, 1).pipe(
          O.flatMap(({ leaf, values }) => several(leaf, "HasAllOf", values)),
          O.orElse(() =>
            pipe(
              O.zipWith(A.get(filters, 0), A.get(filters, 1), (low, high) => ({ low, high })),
              O.filter(() => filters.length === 2),
              O.flatMap(({ low, high }) =>
                isGte(low) && isLte(high)
                  ? pipe(
                      O.zipWith(filterPropertyName(low), filterPropertyName(high), (from, to) => ({ from, to })),
                      O.filter(({ from, to }) => from === to),
                      O.map(({ from: property }) =>
                        Condition.cases.Two.make({ property, operator: "Between", from: low.value, to: high.value })
                      )
                    )
                  : O.none()
              )
            )
          )
        )
    },
    () => O.none<Condition>()
  )
)

// -----------------------------------------------------------------------------
// The chips
// -----------------------------------------------------------------------------

const isAnd = FilterModel.ObjectFilter.guards.And
const isOr = FilterModel.ObjectFilter.guards.Or

/**
 * The chips of a query: the children of its top `And` or `Or`, or the one filter when it is neither, or none.
 *
 * @category getters
 */
export const conditionsOf = (query: TableQuery): ReadonlyArray<ObjectFilter> =>
  O.match(query.where, {
    onNone: A.empty<ObjectFilter>,
    onSome: (where) => (isAnd(where) || isOr(where) ? where.filters : A.of(where))
  })

/**
 * How a query's chips join: "Or" when its top is an `Or`, "And" otherwise.
 *
 * @category getters
 */
export const joinOf = (query: TableQuery): Join => (O.exists(query.where, isOr) ? "Or" : "And")

// Whenever there is a chip, the tree is the join of the chips, even of one, so the join the person chose survives
// the chips coming and going; with none it is no filter, so an empty `And` (refused by the port) never arises.
const withChips: {
  (join: Join, chips: ReadonlyArray<ObjectFilter>): (query: TableQuery) => TableQuery
  (query: TableQuery, join: Join, chips: ReadonlyArray<ObjectFilter>): TableQuery
} = dual(3, (query: TableQuery, join: Join, chips: ReadonlyArray<ObjectFilter>): TableQuery =>
  withParts(query, {
    where: A.isReadonlyArrayEmpty(chips)
      ? O.none()
      : O.some(join === "Or" ? FilterBehavior.some(chips) : FilterBehavior.every(chips))
  })
)

/**
 * Adds a chip at the end, under the query's join.
 *
 * @category combinators
 */
export const addCondition: {
  /**
   * Data-last: the filter first, for a pipe from the query.
   *
   * **Example** (Add a chip in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addCondition, conditionsOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, addCondition(FilterBehavior.eq("name", "Bolt")))
   * conditionsOf(query).length // => 1
   * ```
   */
  (filter: ObjectFilter): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the filter.
   *
   * **Example** (Two chips join under And)
   *
   * ```ts
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addCondition, conditionsOf, joinOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const one = addCondition(TableQuery.empty, FilterBehavior.eq("name", "Bolt"))
   * const two = addCondition(one, FilterBehavior.gt("quantity", 10))
   * const parts = [conditionsOf(two).length, joinOf(two)]
   * parts // => [2, "And"]
   * ```
   */
  (query: TableQuery, filter: ObjectFilter): TableQuery
} = dual(2, (query: TableQuery, filter: ObjectFilter): TableQuery =>
  withChips(query, joinOf(query), A.append(conditionsOf(query), filter))
)

/**
 * Replaces the chip at an index, the others and the join kept. An index with no chip changes nothing.
 *
 * @category combinators
 */
export const replaceCondition: {
  /**
   * Data-last: the index and the filter first, for a pipe from the query.
   *
   * **Example** (Change the second chip)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { conditionsOf, replaceCondition, withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = withConditions(TableQuery.empty, "And", [FilterBehavior.eq("name", "Bolt"), FilterBehavior.gt("quantity", 10)])
   * const changed = pipe(query, replaceCondition(1, FilterBehavior.gt("quantity", 20)))
   * conditionsOf(changed).length // => 2
   * ```
   */
  (index: number, filter: ObjectFilter): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the index and the filter.
   *
   * **Example** (An index with no chip changes nothing)
   *
   * ```ts
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addCondition, conditionsOf, replaceCondition } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = addCondition(TableQuery.empty, FilterBehavior.eq("name", "Bolt"))
   * conditionsOf(replaceCondition(query, 5, FilterBehavior.gt("quantity", 20))) // => conditionsOf(query)
   * ```
   */
  (query: TableQuery, index: number, filter: ObjectFilter): TableQuery
} = dual(3, (query: TableQuery, index: number, filter: ObjectFilter): TableQuery =>
  O.match(A.replace(conditionsOf(query), index, filter), {
    onNone: () => query,
    onSome: (chips) => withChips(query, joinOf(query), chips)
  })
)

/**
 * Removes the chip at an index, the others and the join kept; the last one gone leaves no filter.
 *
 * @category combinators
 */
export const removeCondition: {
  /**
   * Data-last: the index first, for a pipe from the query.
   *
   * **Example** (Remove the only chip)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addCondition, removeCondition } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = addCondition(TableQuery.empty, FilterBehavior.eq("name", "Bolt"))
   * O.isNone(pipe(query, removeCondition(0)).where) // => true
   * ```
   */
  (index: number): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the index.
   *
   * **Example** (The other chips stay)
   *
   * ```ts
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { conditionsOf, removeCondition, withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = withConditions(TableQuery.empty, "Or", [FilterBehavior.eq("name", "Bolt"), FilterBehavior.gt("quantity", 10)])
   * conditionsOf(removeCondition(query, 0)).length // => 1
   * ```
   */
  (query: TableQuery, index: number): TableQuery
} = dual(2, (query: TableQuery, index: number): TableQuery =>
  withChips(query, joinOf(query), A.remove(conditionsOf(query), index))
)

/**
 * Sets how the chips join, the chips kept.
 *
 * @category combinators
 */
export const setJoin: {
  /**
   * Data-last: the join first, for a pipe from the query.
   *
   * **Example** (Join the chips by Or)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { joinOf, setJoin, withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = withConditions(TableQuery.empty, "And", [FilterBehavior.eq("name", "Bolt"), FilterBehavior.gt("quantity", 10)])
   * joinOf(pipe(query, setJoin("Or"))) // => "Or"
   * ```
   */
  (join: Join): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the join.
   *
   * **Example** (The chips are kept)
   *
   * ```ts
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { conditionsOf, setJoin, withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = withConditions(TableQuery.empty, "And", [FilterBehavior.eq("name", "Bolt"), FilterBehavior.gt("quantity", 10)])
   * conditionsOf(setJoin(query, "Or")).length // => 2
   * ```
   */
  (query: TableQuery, join: Join): TableQuery
} = dual(2, (query: TableQuery, join: Join): TableQuery => withChips(query, join, conditionsOf(query)))

/**
 * Sets the conditions and how they join, the sort and the search kept: the filter menu writes its rows this way (a
 * row added, changed, removed or dragged). None leaves no filter.
 *
 * @category combinators
 */
export const withConditions: {
  /**
   * Data-last: the join and the filters first, for a pipe from the query.
   *
   * **Example** (Write the filter menu's rows)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { joinOf, withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, withConditions("Or", [FilterBehavior.eq("name", "Bolt"), FilterBehavior.eq("name", "Nut")]))
   * joinOf(query) // => "Or"
   * ```
   */
  (join: Join, filters: ReadonlyArray<ObjectFilter>): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the join and the filters.
   *
   * **Example** (No rows leave no filter, the search kept)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setSearch, withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const cleared = withConditions(setSearch(TableQuery.empty, "bolt"), "And", [])
   * const parts = [O.isNone(cleared.where), cleared.search]
   * parts // => [true, "bolt"]
   * ```
   */
  (query: TableQuery, join: Join, filters: ReadonlyArray<ObjectFilter>): TableQuery
} = dual(3, (query: TableQuery, join: Join, filters: ReadonlyArray<ObjectFilter>): TableQuery =>
  withChips(query, join, filters)
)

/**
 * Removes every chip; the sort and the search are kept.
 *
 * @category combinators
 */
export const clearFilters = (query: TableQuery): TableQuery => withParts(query, { where: O.none() })

/**
 * Today's Reset: every filter, each relative range and the search cleared (the join goes with the filters); the sort
 * is kept.
 *
 * @category combinators
 */
export const clearAll = (query: TableQuery): TableQuery => withParts(query, { where: O.none(), search: "", within: [] })

// -----------------------------------------------------------------------------
// The quick facets
// -----------------------------------------------------------------------------

const isOn =
  (property: PropertyApiName) =>
  (filter: FilterModel.PropertyFilter): boolean =>
    O.contains(filterPropertyName(filter), property)

// The condition a quick facet writes, read back: an `In` of the values ticked, `IsNull` for "Not set" alone, or an
// `Or` of the two. Any other shape on the property (a filter menu's "is none of") is not the facet's.
const facetChoiceOf =
  (property: PropertyApiName) =>
  (filter: ObjectFilter): O.Option<FacetChoice> => {
    const on = isOn(property)
    const leafChoice = (leaf: ObjectFilter): O.Option<FacetChoice> =>
      isIn(leaf) && on(leaf)
        ? O.some(FacetChoice.make({ values: leaf.value, blank: false }))
        : FilterModel.ObjectFilter.guards.IsNull(leaf) && leaf.value && on(leaf)
          ? O.some(FacetChoice.make({ values: [], blank: true }))
          : O.none()
    return FilterModel.ObjectFilter.guards.Or(filter) && filter.filters.length === 2
      ? A.get(filter.filters, 0).pipe(
          O.flatMap(leafChoice),
          O.zipWith(O.flatMap(A.get(filter.filters, 1), leafChoice), (first, second) =>
            FacetChoice.make({ values: A.appendAll(first.values, second.values), blank: first.blank || second.blank })
          ),
          O.filter((choice) => A.isReadonlyArrayNonEmpty(choice.values) && choice.blank)
        )
      : leafChoice(filter)
  }

/**
 * What a quick facet shows ticked on a property: read from the first condition of the query that is the facet's own.
 *
 * @category getters
 */
export const facetChosen: {
  /**
   * Data-last: the property first, for a reader of each query.
   *
   * **Example** (Read a facet's ticks back)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { FacetChoice } from "@beep/table-schema/Facet"
   * import { facetChosen, setFacet } from "@inventory/data-table/QueryEdit.rules"
   *
   * const unit = PropertyApiName.make("unit")
   * const ticked = FacetChoice.make({ values: ["Each", "Box"], blank: false })
   * pipe(setFacet(TableQuery.empty, unit, ticked), facetChosen(unit)) // => ticked
   * ```
   */
  (property: PropertyApiName): (query: TableQuery) => FacetChoice
  /**
   * Data-first: the query and the property.
   *
   * **Example** (Nothing ticked on a query without the facet)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { FacetChoice } from "@beep/table-schema/Facet"
   * import { facetChosen } from "@inventory/data-table/QueryEdit.rules"
   *
   * facetChosen(TableQuery.empty, PropertyApiName.make("unit")) // => FacetChoice.make({ values: [], blank: false })
   * ```
   */
  (query: TableQuery, property: PropertyApiName): FacetChoice
} = dual(2, (query: TableQuery, property: PropertyApiName): FacetChoice => {
  // The values and the blank the facet's own condition ticks; with none, nothing is ticked.
  const found = A.findFirst(conditionsOf(query), facetChoiceOf(property))
  return FacetChoice.make({
    values: A.flatMap(O.toArray(found), (choice) => choice.values),
    blank: O.exists(found, (choice) => choice.blank)
  })
})

/**
 * What a quick facet has ticked after a tick in its list, given the keys the list gives back (each value by its text,
 * "Not set" by `notSetKey`): every value chosen or listed whose key is still ticked, the chosen ones first. A value
 * chosen that the list does not show (held by no row now, past the list's length, or the list not read yet) stays
 * chosen until it is unticked; only the value unticked goes.
 *
 * @category combinators
 */
export const tickedChoice: {
  /**
   * Data-last: the listed values, the keys still ticked and the "Not set" key first, for a pipe from the choice held.
   *
   * **Example** (Untick a value)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { FacetChoice } from "@beep/table-schema/Facet"
   * import { tickedChoice } from "@inventory/data-table/QueryEdit.rules"
   *
   * const held = FacetChoice.make({ values: ["Each", "Box"], blank: false })
   * pipe(held, tickedChoice(["Each", "Box"], ["Box"], "not-set")) // => FacetChoice.make({ values: ["Box"], blank: false })
   * ```
   */
  (
    listed: ReadonlyArray<ScalarValue>,
    keys: ReadonlyArray<string>,
    notSetKey: string
  ): (chosen: FacetChoice) => FacetChoice
  /**
   * Data-first: the choice held, the listed values, the keys still ticked and the "Not set" key.
   *
   * **Example** (Tick "Not set" beside a value)
   *
   * ```ts
   * import { FacetChoice } from "@beep/table-schema/Facet"
   * import { tickedChoice } from "@inventory/data-table/QueryEdit.rules"
   *
   * const held = FacetChoice.make({ values: [], blank: false })
   * tickedChoice(held, ["Each", "Box"], ["Each", "not-set"], "not-set") // => FacetChoice.make({ values: ["Each"], blank: true })
   * ```
   */
  (chosen: FacetChoice, listed: ReadonlyArray<ScalarValue>, keys: ReadonlyArray<string>, notSetKey: string): FacetChoice
} = dual(
  4,
  (
    chosen: FacetChoice,
    listed: ReadonlyArray<ScalarValue>,
    keys: ReadonlyArray<string>,
    notSetKey: string
  ): FacetChoice =>
    FacetChoice.make({
      values: A.filter(
        A.dedupeWith(A.appendAll(chosen.values, listed), (one, other) => String(one) === String(other)),
        (value) => A.contains(keys, String(value))
      ),
      blank: A.contains(keys, notSetKey)
    })
)

/**
 * The condition a quick facet writes for a choice: the values ticked as an `In`, "Not set" as an `IsNull`, both as an
 * `Or` of the two; none when nothing is ticked.
 *
 * @category converting
 */
export const facetFilter: {
  /**
   * Data-last: the choice first, for a pipe from the property.
   *
   * **Example** (Nothing ticked writes no condition)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { FacetChoice } from "@beep/table-schema/Facet"
   * import { facetFilter } from "@inventory/data-table/QueryEdit.rules"
   *
   * pipe(PropertyApiName.make("unit"), facetFilter(FacetChoice.make({ values: [], blank: false }))) // => O.none()
   * ```
   */
  (choice: FacetChoice): (property: PropertyApiName) => O.Option<ObjectFilter>
  /**
   * Data-first: the property and the choice.
   *
   * **Example** (Values ticked write an In)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { FacetChoice } from "@beep/table-schema/Facet"
   * import { facetFilter } from "@inventory/data-table/QueryEdit.rules"
   *
   * const written = facetFilter(PropertyApiName.make("unit"), FacetChoice.make({ values: ["Each"], blank: false }))
   * O.map(written, (filter) => filter.type) // => O.some("In")
   * ```
   */
  (property: PropertyApiName, choice: FacetChoice): O.Option<ObjectFilter>
} = dual(2, (property: PropertyApiName, choice: FacetChoice): O.Option<ObjectFilter> => {
  const values = A.isReadonlyArrayNonEmpty(choice.values)
    ? O.some(FilterBehavior.oneOf(property, choice.values))
    : O.none()
  const blank = choice.blank ? O.some(FilterBehavior.isNull(property)) : O.none()
  return O.match(values, {
    onNone: () => blank,
    onSome: (inValues) =>
      O.match(blank, {
        onNone: () => O.some(inValues),
        onSome: (isNull) => O.some(FilterBehavior.some([inValues, isNull]))
      })
  })
})

/**
 * Sets what a quick facet has ticked on a property: its condition is replaced in its place (added at the end when it
 * had none, removed when nothing is ticked), the other conditions and the join kept.
 *
 * @category combinators
 */
export const setFacet: {
  /**
   * Data-last: the property and the choice first, for a pipe from the query.
   *
   * **Example** (Tick values on a facet)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { FacetChoice } from "@beep/table-schema/Facet"
   * import { conditionsOf, setFacet } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, setFacet(PropertyApiName.make("unit"), FacetChoice.make({ values: ["Each"], blank: false })))
   * conditionsOf(query).length // => 1
   * ```
   */
  (property: PropertyApiName, choice: FacetChoice): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the property and the choice.
   *
   * **Example** (Unticking everything removes the facet's condition)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { FacetChoice } from "@beep/table-schema/Facet"
   * import { setFacet } from "@inventory/data-table/QueryEdit.rules"
   *
   * const unit = PropertyApiName.make("unit")
   * const ticked = setFacet(TableQuery.empty, unit, FacetChoice.make({ values: ["Each"], blank: false }))
   * O.isNone(setFacet(ticked, unit, FacetChoice.make({ values: [], blank: false })).where) // => true
   * ```
   */
  (query: TableQuery, property: PropertyApiName, choice: FacetChoice): TableQuery
} = dual(3, (query: TableQuery, property: PropertyApiName, choice: FacetChoice): TableQuery => {
  const next = facetFilter(property, choice)
  const at = A.findFirstIndex(conditionsOf(query), (filter) => O.isSome(facetChoiceOf(property)(filter)))
  return O.match(at, {
    onNone: () => O.match(next, { onNone: () => query, onSome: (filter) => addCondition(query, filter) }),
    onSome: (index) =>
      O.match(next, {
        onNone: () => removeCondition(query, index),
        onSome: (filter) => replaceCondition(query, index, filter)
      })
  })
})

// -----------------------------------------------------------------------------
// The slider and the calendar
// -----------------------------------------------------------------------------

// The first condition of the query a quick control owns on a property: one that reads back as one of its operators
// there, and its place among the conditions.
const ownedBy: {
  (
    property: PropertyApiName,
    operators: ReadonlyArray<ConditionOperator>
  ): (query: TableQuery) => O.Option<{ readonly index: number; readonly condition: Condition }>
  (
    query: TableQuery,
    property: PropertyApiName,
    operators: ReadonlyArray<ConditionOperator>
  ): O.Option<{ readonly index: number; readonly condition: Condition }>
} = dual(
  3,
  (
    query: TableQuery,
    property: PropertyApiName,
    operators: ReadonlyArray<ConditionOperator>
  ): O.Option<{ readonly index: number; readonly condition: Condition }> =>
    A.findFirst(conditionsOf(query), (filter, index) =>
      pipe(
        fromFilter(filter, {}),
        O.filter((condition) => condition.property === property && A.contains(operators, condition.operator)),
        O.map((condition) => ({ index, condition }))
      )
    )
)

// Writes a quick control's condition in its place: added at the end when it had none, removed when there is none
// now, the other conditions and the join kept.
const writeOwned: {
  (owned: O.Option<{ readonly index: number }>, next: O.Option<ObjectFilter>): (query: TableQuery) => TableQuery
  (query: TableQuery, owned: O.Option<{ readonly index: number }>, next: O.Option<ObjectFilter>): TableQuery
} = dual(
  3,
  (query: TableQuery, owned: O.Option<{ readonly index: number }>, next: O.Option<ObjectFilter>): TableQuery =>
    O.match(owned, {
      onNone: () => O.match(next, { onNone: () => query, onSome: (filter) => addCondition(query, filter) }),
      onSome: ({ index }) =>
        O.match(next, {
          onNone: () => removeCondition(query, index),
          onSome: (filter) => replaceCondition(query, index, filter)
        })
    })
)

const setOwned: {
  (
    property: PropertyApiName,
    operators: ReadonlyArray<ConditionOperator>,
    next: O.Option<Condition>
  ): (query: TableQuery) => TableQuery
  (
    query: TableQuery,
    property: PropertyApiName,
    operators: ReadonlyArray<ConditionOperator>,
    next: O.Option<Condition>
  ): TableQuery
} = dual(
  4,
  (
    query: TableQuery,
    property: PropertyApiName,
    operators: ReadonlyArray<ConditionOperator>,
    next: O.Option<Condition>
  ): TableQuery => writeOwned(query, ownedBy(query, property, operators), O.map(next, toFilter))
)

const rangeOperators: ReadonlyArray<ConditionOperator> = ["Between"]

/**
 * The range today's slider shows chosen on a property: the first "is between" on it, as its two ends.
 *
 * @category getters
 */
export const rangeChosen: {
  /**
   * Data-last: the property first, for a reader of each query.
   *
   * **Example** (Read the slider's range back)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { rangeChosen, setRange } from "@inventory/data-table/QueryEdit.rules"
   *
   * const price = PropertyApiName.make("price")
   * pipe(setRange(TableQuery.empty, price, O.some([10, 20] as const)), rangeChosen(price)) // => O.some([10, 20] as const)
   * ```
   */
  (property: PropertyApiName): (query: TableQuery) => O.Option<readonly [ScalarValue, ScalarValue]>
  /**
   * Data-first: the query and the property.
   *
   * **Example** (No range chosen)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { rangeChosen } from "@inventory/data-table/QueryEdit.rules"
   *
   * rangeChosen(TableQuery.empty, PropertyApiName.make("price")) // => O.none()
   * ```
   */
  (query: TableQuery, property: PropertyApiName): O.Option<readonly [ScalarValue, ScalarValue]>
} = dual(2, (query: TableQuery, property: PropertyApiName): O.Option<readonly [ScalarValue, ScalarValue]> =>
  O.flatMap(ownedBy(query, property, rangeOperators), ({ condition }) =>
    Condition.guards.Two(condition) ? O.some([condition.from, condition.to] as const) : O.none()
  )
)

/**
 * Sets the range today's slider writes on a property: an "is between" of its two ends in place of the one it wrote,
 * or none, which removes it.
 *
 * @category combinators
 */
export const setRange: {
  /**
   * Data-last: the property and the range first, for a pipe from the query.
   *
   * **Example** (Choose a range)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { conditionsOf, setRange } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, setRange(PropertyApiName.make("price"), O.some([10, 20] as const)))
   * conditionsOf(query).length // => 1
   * ```
   */
  (property: PropertyApiName, range: O.Option<readonly [ScalarValue, ScalarValue]>): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the property and the range.
   *
   * **Example** (No range removes the one written)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setRange } from "@inventory/data-table/QueryEdit.rules"
   *
   * const price = PropertyApiName.make("price")
   * const chosen = setRange(TableQuery.empty, price, O.some([10, 20] as const))
   * O.isNone(setRange(chosen, price, O.none()).where) // => true
   * ```
   */
  (query: TableQuery, property: PropertyApiName, range: O.Option<readonly [ScalarValue, ScalarValue]>): TableQuery
} = dual(
  3,
  (query: TableQuery, property: PropertyApiName, range: O.Option<readonly [ScalarValue, ScalarValue]>): TableQuery =>
    setOwned(
      query,
      property,
      rangeOperators,
      O.map(range, ([from, to]) => Condition.cases.Two.make({ property, operator: "Between", from, to }))
    )
)

/**
 * Sets the range the slider's boxes give on a column, each end read as the column's value: an end it cannot read (21.5
 * on a whole number) fails with the type it was read as, and the query keeps the range it had (the box is marked);
 * none, which only Clear or the whole span gives, removes it.
 *
 * @category combinators
 */
export const setRangeOf: {
  /**
   * Data-last: the column and the range first, for a pipe from the query.
   *
   * **Example** (An end a whole number cannot hold is refused)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setRangeOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * Result.getFailure(pipe(TableQuery.empty, setRangeOf({ property: quantity }, O.some([10, 21.5])))) // => O.some("Integer")
   * ```
   */
  (
    column: { readonly property: PropertyDescription },
    range: O.Option<readonly [number, number]>
  ): (query: TableQuery) => Result.Result<TableQuery, PropertyTypeKind>
  /**
   * Data-first: the query, the column and the range.
   *
   * **Example** (Set a range and read it back)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { rangeChosen, setRangeOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const query = setRangeOf(TableQuery.empty, { property: quantity }, O.some([10, 20]))
   * pipe(
   *   query,
   *   Result.getSuccess,
   *   O.flatMap(rangeChosen(PropertyApiName.make("quantity"))),
   *   O.map(([from, to]) => [from, to])
   * ) // => O.some([10, 20])
   * ```
   */
  (
    query: TableQuery,
    column: { readonly property: PropertyDescription },
    range: O.Option<readonly [number, number]>
  ): Result.Result<TableQuery, PropertyTypeKind>
} = dual(
  3,
  (
    query: TableQuery,
    column: { readonly property: PropertyDescription },
    range: O.Option<readonly [number, number]>
  ): Result.Result<TableQuery, PropertyTypeKind> => {
    const property = PropertyApiName.make(column.property.name)
    return O.match(range, {
      onNone: () => Result.succeed(setRange(query, property, O.none())),
      onSome: ([from, to]) =>
        Result.map(Result.all([operandOf(column, String(from)), operandOf(column, String(to))]), ([start, end]) =>
          setRange(query, property, O.some([start, end] as const))
        )
    })
  }
)

const dayOperators: ReadonlyArray<ConditionOperator> = ["Is", "Between"]

/**
 * The days today's calendar filter shows chosen on a property: one day ("is"), or a first and a last ("is between").
 *
 * @category getters
 */
export const daysChosen: {
  /**
   * Data-last: the property first, for a reader of each query.
   *
   * **Example** (Read one picked day back)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { daysChosen, setDays } from "@inventory/data-table/QueryEdit.rules"
   *
   * const received = PropertyApiName.make("received")
   * const query = setDays(TableQuery.empty, received, O.some({ from: "2024-03-04", to: O.none() }))
   * O.map(pipe(query, daysChosen(received)), (days) => days.from) // => O.some("2024-03-04")
   * ```
   */
  (
    property: PropertyApiName
  ): (query: TableQuery) => O.Option<{ readonly from: ScalarValue; readonly to: O.Option<ScalarValue> }>
  /**
   * Data-first: the query and the property.
   *
   * **Example** (No day picked)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { daysChosen } from "@inventory/data-table/QueryEdit.rules"
   *
   * daysChosen(TableQuery.empty, PropertyApiName.make("received")) // => O.none()
   * ```
   */
  (
    query: TableQuery,
    property: PropertyApiName
  ): O.Option<{ readonly from: ScalarValue; readonly to: O.Option<ScalarValue> }>
} = dual(2, (query: TableQuery, property: PropertyApiName) =>
  O.flatMap(ownedBy(query, property, dayOperators), ({ condition }) =>
    Condition.match(condition, {
      None: () => O.none(),
      One: ({ value }) => O.some({ from: value, to: O.none<ScalarValue>() }),
      Two: ({ from, to }) => O.some({ from, to: O.some(to) }),
      Several: () => O.none()
    })
  )
)

/**
 * The relative range a calendar filter keeps a property within, when one is chosen.
 *
 * @category getters
 */
export const withinChosen: {
  /**
   * Data-last: the property first, for a reader of each query.
   *
   * **Example** (Read a quick choice back)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setWithin, withinChosen } from "@inventory/data-table/QueryEdit.rules"
   *
   * const received = PropertyApiName.make("received")
   * pipe(setWithin(TableQuery.empty, received, O.some("Last7Days")), withinChosen(received)) // => O.some("Last7Days")
   * ```
   */
  (property: PropertyApiName): (query: TableQuery) => O.Option<RelativeRange>
  /**
   * Data-first: the query and the property.
   *
   * **Example** (No range chosen)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { withinChosen } from "@inventory/data-table/QueryEdit.rules"
   *
   * withinChosen(TableQuery.empty, PropertyApiName.make("received")) // => O.none()
   * ```
   */
  (query: TableQuery, property: PropertyApiName): O.Option<RelativeRange>
} = dual(2, (query: TableQuery, property: PropertyApiName): O.Option<RelativeRange> =>
  O.map(
    A.findFirst(query.within, (within) => within.property === property),
    (within) => within.range
  )
)

/**
 * Keeps a property within a relative range, as a calendar filter's quick choice does, or none: the days the calendar
 * picked on it go, since a column is kept within one range of days at a time. The range is kept, never its days.
 *
 * @category combinators
 */
export const setWithin: {
  /**
   * Data-last: the property and the range first, for a pipe from the query.
   *
   * **Example** (Keep a column within the last 30 days)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setWithin } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, setWithin(PropertyApiName.make("received"), O.some("Last30Days")))
   * query.within.length // => 1
   * ```
   */
  (property: PropertyApiName, range: O.Option<RelativeRange>): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the property and the range.
   *
   * **Example** (A quick choice replaces the picked days)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setDays, setWithin } from "@inventory/data-table/QueryEdit.rules"
   *
   * const received = PropertyApiName.make("received")
   * const picked = setDays(TableQuery.empty, received, O.some({ from: "2024-03-04", to: O.none() }))
   * O.isNone(setWithin(picked, received, O.some("ThisMonth")).where) // => true
   * ```
   */
  (query: TableQuery, property: PropertyApiName, range: O.Option<RelativeRange>): TableQuery
} = dual(3, (query: TableQuery, property: PropertyApiName, range: O.Option<RelativeRange>): TableQuery => {
  const others = A.filter(query.within, (within) => within.property !== property)
  const withoutDays = setInstantDays(setDays(query, property, O.none()), property, O.none())
  return withParts(O.isSome(range) ? withoutDays : query, {
    within: O.match(range, {
      onNone: () => others,
      onSome: (chosen) => A.append(others, WithinRange.make({ property, range: chosen }))
    })
  })
})

/**
 * Sets the days today's calendar filter writes on a property: one day as "is", a first and a last as "is between"
 * (the same day twice is one day, as today's), none removes it.
 *
 * @category combinators
 */
export const setDays: {
  /**
   * Data-last: the property and the days first, for a pipe from the query.
   *
   * **Example** (Pick a first and a last day)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { daysChosen, setDays } from "@inventory/data-table/QueryEdit.rules"
   *
   * const received = PropertyApiName.make("received")
   * const query = pipe(TableQuery.empty, setDays(received, O.some({ from: "2024-03-01", to: O.some("2024-03-31") })))
   * O.map(daysChosen(query, received), (days) => days.to) // => O.some(O.some("2024-03-31"))
   * ```
   */
  (
    property: PropertyApiName,
    days: O.Option<{ readonly from: ScalarValue; readonly to: O.Option<ScalarValue> }>
  ): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the property and the days.
   *
   * **Example** (No days remove the condition)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setDays } from "@inventory/data-table/QueryEdit.rules"
   *
   * const received = PropertyApiName.make("received")
   * const picked = setDays(TableQuery.empty, received, O.some({ from: "2024-03-04", to: O.none() }))
   * O.isNone(setDays(picked, received, O.none()).where) // => true
   * ```
   */
  (
    query: TableQuery,
    property: PropertyApiName,
    days: O.Option<{ readonly from: ScalarValue; readonly to: O.Option<ScalarValue> }>
  ): TableQuery
} = dual(
  3,
  (
    query: TableQuery,
    property: PropertyApiName,
    days: O.Option<{ readonly from: ScalarValue; readonly to: O.Option<ScalarValue> }>
  ): TableQuery =>
    setOwned(
      query,
      property,
      dayOperators,
      O.map(days, ({ from, to }) =>
        to.pipe(
          O.filter((last) => last !== from),
          O.match({
            onNone: (): Condition => Condition.cases.One.make({ property, operator: "Is", value: from }),
            onSome: (last): Condition => Condition.cases.Two.make({ property, operator: "Between", from, to: last })
          })
        )
      )
    )
)

// The first condition the calendar wrote on a column of instants: one that reads back as one day or a first and a
// last day on it, as the filter menu reads it.
const instantDaysOwned: {
  (
    property: PropertyApiName
  ): (query: TableQuery) => O.Option<{ readonly index: number; readonly days: ReadonlyArray<string> }>
  (
    query: TableQuery,
    property: PropertyApiName
  ): O.Option<{ readonly index: number; readonly days: ReadonlyArray<string> }>
} = dual(
  2,
  (
    query: TableQuery,
    property: PropertyApiName
  ): O.Option<{ readonly index: number; readonly days: ReadonlyArray<string> }> =>
    A.findFirst(conditionsOf(query), (filter, index) =>
      pipe(
        daysOfInstantFilter(filter),
        O.filter((draft) => draft.property === property && A.contains(dayOperators, draft.operator)),
        O.map((draft) => ({ index, days: draft.texts }))
      )
    )
)

/**
 * The days today's calendar shows chosen on a column of instants (a Timestamp): the day or days a condition it wrote
 * reads back as, as the filter menu reads them.
 *
 * @category getters
 */
export const instantDaysChosen: {
  /**
   * Data-last: the property first, for a reader of each query.
   *
   * **Example** (Read a day written on a column of instants)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { instantDaysChosen, setInstantDays } from "@inventory/data-table/QueryEdit.rules"
   *
   * const savedAt = PropertyApiName.make("savedAt")
   * const query = setInstantDays(TableQuery.empty, savedAt, O.some({ from: "2024-03-04", to: O.none() }))
   * O.isSome(pipe(query, instantDaysChosen(savedAt))) // => true
   * ```
   */
  (property: PropertyApiName): (query: TableQuery) => O.Option<{ readonly from: string; readonly to: O.Option<string> }>
  /**
   * Data-first: the query and the property.
   *
   * **Example** (No day picked)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { instantDaysChosen } from "@inventory/data-table/QueryEdit.rules"
   *
   * instantDaysChosen(TableQuery.empty, PropertyApiName.make("savedAt")) // => O.none()
   * ```
   */
  (query: TableQuery, property: PropertyApiName): O.Option<{ readonly from: string; readonly to: O.Option<string> }>
} = dual(2, (query: TableQuery, property: PropertyApiName) =>
  O.flatMap(instantDaysOwned(query, property), ({ days }) =>
    O.map(A.get(days, 0), (from) => ({ from, to: A.get(days, 1) }))
  )
)

/**
 * Sets the days today's calendar writes on a column of instants, as the filter menu writes a day there: one day as
 * "is" (from its start to the start of the next), a first and a last as "is between" (the start of the first to the
 * end of the last), the same day twice as one day; none removes it.
 *
 * @category combinators
 */
export const setInstantDays: {
  /**
   * Data-last: the property and the days first, for a pipe from the query.
   *
   * **Example** (Pick one day on a column of instants)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { conditionsOf, setInstantDays } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, setInstantDays(PropertyApiName.make("savedAt"), O.some({ from: "2024-03-04", to: O.none() })))
   * conditionsOf(query).length // => 1
   * ```
   */
  (
    property: PropertyApiName,
    days: O.Option<{ readonly from: string; readonly to: O.Option<string> }>
  ): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the property and the days.
   *
   * **Example** (No days remove the condition)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setInstantDays } from "@inventory/data-table/QueryEdit.rules"
   *
   * const savedAt = PropertyApiName.make("savedAt")
   * const picked = setInstantDays(TableQuery.empty, savedAt, O.some({ from: "2024-03-04", to: O.none() }))
   * O.isNone(setInstantDays(picked, savedAt, O.none()).where) // => true
   * ```
   */
  (
    query: TableQuery,
    property: PropertyApiName,
    days: O.Option<{ readonly from: string; readonly to: O.Option<string> }>
  ): TableQuery
} = dual(
  3,
  (
    query: TableQuery,
    property: PropertyApiName,
    days: O.Option<{ readonly from: string; readonly to: O.Option<string> }>
  ): TableQuery =>
    writeOwned(
      query,
      instantDaysOwned(query, property),
      O.flatMap(days, ({ from, to }) =>
        to.pipe(
          O.filter((last) => last !== from),
          O.match({
            onNone: () => instantFilterOfDays(property, "Is", [from]),
            onSome: (last) => instantFilterOfDays(property, "Between", [from, last])
          })
        )
      )
    )
)

// -----------------------------------------------------------------------------
// The sort
// -----------------------------------------------------------------------------

// A key sorts the rows descending only where it says so.
const directionOf = (ordering: PropertyOrdering): SortDirection =>
  O.exists(ordering.direction, (direction) => direction === "Desc") ? "Desc" : "Asc"

const key: {
  (direction: SortDirection): (property: PropertyApiName) => PropertyOrdering
  (property: PropertyApiName, direction: SortDirection): PropertyOrdering
} = dual(2, (property: PropertyApiName, direction: SortDirection): PropertyOrdering =>
  PropertyOrdering.make({ property, direction: O.some(direction) })
)

// The keys with the one at an index changed; an index with no key changes nothing.
const replaceAt: {
  (
    index: number,
    change: (ordering: PropertyOrdering) => PropertyOrdering
  ): (orderBy: ReadonlyArray<PropertyOrdering>) => ReadonlyArray<PropertyOrdering>
  (
    orderBy: ReadonlyArray<PropertyOrdering>,
    index: number,
    change: (ordering: PropertyOrdering) => PropertyOrdering
  ): ReadonlyArray<PropertyOrdering>
} = dual(
  3,
  (
    orderBy: ReadonlyArray<PropertyOrdering>,
    index: number,
    change: (ordering: PropertyOrdering) => PropertyOrdering
  ): ReadonlyArray<PropertyOrdering> => A.map(orderBy, (ordering, at) => (at === index ? change(ordering) : ordering))
)

const indexOf: {
  (property: PropertyApiName): (query: TableQuery) => O.Option<number>
  (query: TableQuery, property: PropertyApiName): O.Option<number>
} = dual(2, (query: TableQuery, property: PropertyApiName): O.Option<number> =>
  A.findFirstIndex(query.orderBy, (ordering) => ordering.property === property)
)

/**
 * Where a column stands in the sort, and which way: none when it does not sort the rows.
 *
 * @category getters
 */
export const sortPriority: {
  /**
   * Data-last: the property first, for a reader of each query.
   *
   * **Example** (A column sorted first, largest first)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { sortFirst, sortPriority } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = PropertyApiName.make("name")
   * pipe(sortFirst(TableQuery.empty, name, "Desc"), sortPriority(name)) // => O.some({ index: 0, direction: "Desc" })
   * ```
   */
  (
    property: PropertyApiName
  ): (query: TableQuery) => O.Option<{ readonly index: number; readonly direction: SortDirection }>
  /**
   * Data-first: the query and the property.
   *
   * **Example** (A column that does not sort the rows)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { sortPriority } from "@inventory/data-table/QueryEdit.rules"
   *
   * sortPriority(TableQuery.empty, PropertyApiName.make("name")) // => O.none()
   * ```
   */
  (
    query: TableQuery,
    property: PropertyApiName
  ): O.Option<{ readonly index: number; readonly direction: SortDirection }>
} = dual(2, (query: TableQuery, property: PropertyApiName) =>
  O.flatMap(indexOf(query, property), (index) =>
    O.map(A.get(query.orderBy, index), (ordering) => ({ index, direction: directionOf(ordering) }))
  )
)

/**
 * A heading's sort, as today's column heading has it: choosing the direction the column already sorts by takes the
 * column out of the sort; any other choice puts the column first in that direction and keeps the other keys after it,
 * in their order.
 *
 * @category combinators
 */
export const sortFirst: {
  /**
   * Data-last: the property and the direction first, for a pipe from the query.
   *
   * **Example** (Sort by a heading)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, sortFirst } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = addSortKey(TableQuery.empty, PropertyApiName.make("sku"))
   * const sorted = pipe(query, sortFirst(PropertyApiName.make("name"), "Asc"))
   * A.map(sorted.orderBy, (ordering) => ordering.property) // => ["name", "sku"]
   * ```
   */
  (property: PropertyApiName, direction: SortDirection): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the property and the direction.
   *
   * **Example** (Choosing the direction held takes the column out)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { sortFirst } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = PropertyApiName.make("name")
   * sortFirst(sortFirst(TableQuery.empty, name, "Asc"), name, "Asc").orderBy // => []
   * ```
   */
  (query: TableQuery, property: PropertyApiName, direction: SortDirection): TableQuery
} = dual(3, (query: TableQuery, property: PropertyApiName, direction: SortDirection): TableQuery =>
  O.exists(sortPriority(query, property), (found) => found.direction === direction)
    ? removeSortOf(query, property)
    : withParts(query, {
        orderBy: A.prepend(
          A.filter(query.orderBy, (ordering) => ordering.property !== property),
          key(property, direction)
        )
      })
)

/**
 * The Sort menu's "Then sort by": a column added last, smallest first. A column already in the sort changes nothing.
 *
 * @category combinators
 */
export const addSortKey: {
  /**
   * Data-last: the property first, for a pipe from the query.
   *
   * **Example** (Then sort by another column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, addSortKey(PropertyApiName.make("name")), addSortKey(PropertyApiName.make("sku")))
   * A.map(query.orderBy, (ordering) => ordering.property) // => ["name", "sku"]
   * ```
   */
  (property: PropertyApiName): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the property.
   *
   * **Example** (A column already sorted changes nothing)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey } from "@inventory/data-table/QueryEdit.rules"
   *
   * const once = addSortKey(TableQuery.empty, PropertyApiName.make("name"))
   * addSortKey(once, PropertyApiName.make("name")).orderBy.length // => 1
   * ```
   */
  (query: TableQuery, property: PropertyApiName): TableQuery
} = dual(2, (query: TableQuery, property: PropertyApiName): TableQuery =>
  O.isSome(indexOf(query, property))
    ? query
    : withParts(query, { orderBy: A.append(query.orderBy, key(property, "Asc")) })
)

/**
 * Sets the sort keys as the sort menu lists them (a drag, a change of field or of direction, a key removed).
 *
 * @category combinators
 */
export const setOrderBy: {
  /**
   * Data-last: the sort keys first, for a pipe from the query.
   *
   * **Example** (Write the sort menu's keys)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setOrderBy } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, setOrderBy([PropertyOrdering.make({ property: PropertyApiName.make("name") })]))
   * query.orderBy.length // => 1
   * ```
   */
  (orderBy: ReadonlyArray<PropertyOrdering>): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the sort keys.
   *
   * **Example** (No keys keep the rows' own order)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, setOrderBy } from "@inventory/data-table/QueryEdit.rules"
   *
   * setOrderBy(addSortKey(TableQuery.empty, PropertyApiName.make("name")), []).orderBy // => []
   * ```
   */
  (query: TableQuery, orderBy: ReadonlyArray<PropertyOrdering>): TableQuery
} = dual(2, (query: TableQuery, orderBy: ReadonlyArray<PropertyOrdering>): TableQuery => withParts(query, { orderBy }))

const sameOrder: {
  (right: ReadonlyArray<PropertyOrdering>): (left: ReadonlyArray<PropertyOrdering>) => boolean
  (left: ReadonlyArray<PropertyOrdering>, right: ReadonlyArray<PropertyOrdering>): boolean
} = dual(
  2,
  (left: ReadonlyArray<PropertyOrdering>, right: ReadonlyArray<PropertyOrdering>): boolean =>
    left.length === right.length &&
    A.every(
      A.zip(left, right),
      ([one, other]) => one.property === other.property && directionOf(one) === directionOf(other)
    )
)

/**
 * The order the rows are shown in: the order chosen; else the table's own when nothing is searched (today's Items
 * opens on SKU ascending, said on its heading); else none, as today's sets its default aside while searching. Reset
 * sorting chooses nothing, so it goes back to the table's own.
 *
 * @category getters
 */
export const orderShown: {
  /**
   * Data-last: the table's own order first, for a reader of each query.
   *
   * **Example** (The table's own order while nothing is chosen)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { orderShown } from "@inventory/data-table/QueryEdit.rules"
   *
   * const own = [PropertyOrdering.make({ property: PropertyApiName.make("sku") })]
   * pipe(TableQuery.empty, orderShown(own)) // => own
   * ```
   */
  (defaultOrder: ReadonlyArray<PropertyOrdering>): (query: TableQuery) => ReadonlyArray<PropertyOrdering>
  /**
   * Data-first: the query and the table's own order.
   *
   * **Example** (A search sets the table's own order aside)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { orderShown, setSearch } from "@inventory/data-table/QueryEdit.rules"
   *
   * const own = [PropertyOrdering.make({ property: PropertyApiName.make("sku") })]
   * orderShown(setSearch(TableQuery.empty, "bolt"), own) // => []
   * ```
   */
  (query: TableQuery, defaultOrder: ReadonlyArray<PropertyOrdering>): ReadonlyArray<PropertyOrdering>
} = dual(2, (query: TableQuery, defaultOrder: ReadonlyArray<PropertyOrdering>): ReadonlyArray<PropertyOrdering> =>
  A.isReadonlyArrayNonEmpty(query.orderBy) ? query.orderBy : Str.isEmpty(query.search) ? defaultOrder : A.empty()
)

/**
 * The query with the order it is shown in: what the source is asked for.
 *
 * @category combinators
 */
export const withOrderShown: {
  /**
   * Data-last: the table's own order first, for a pipe from the query.
   *
   * **Example** (Ask the source in the table's own order)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { withOrderShown } from "@inventory/data-table/QueryEdit.rules"
   *
   * const own = [PropertyOrdering.make({ property: PropertyApiName.make("sku") })]
   * pipe(TableQuery.empty, withOrderShown(own)).orderBy // => own
   * ```
   */
  (defaultOrder: ReadonlyArray<PropertyOrdering>): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the table's own order.
   *
   * **Example** (An order chosen is kept)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, withOrderShown } from "@inventory/data-table/QueryEdit.rules"
   *
   * const own = [PropertyOrdering.make({ property: PropertyApiName.make("sku") })]
   * const chosen = addSortKey(TableQuery.empty, PropertyApiName.make("name"))
   * A.map(withOrderShown(chosen, own).orderBy, (ordering) => ordering.property) // => ["name"]
   * ```
   */
  (query: TableQuery, defaultOrder: ReadonlyArray<PropertyOrdering>): TableQuery
} = dual(2, (query: TableQuery, defaultOrder: ReadonlyArray<PropertyOrdering>): TableQuery =>
  withParts(query, { orderBy: orderShown(query, defaultOrder) })
)

/**
 * A new order as the query keeps it: nothing chosen when it is the table's own (so the address writes `sort` only when
 * it differs from it, as today's), else the order.
 *
 * @category combinators
 */
export const chooseOrder: {
  /**
   * Data-last: the new order and the table's own first, for a pipe from the query.
   *
   * **Example** (Choosing the table's own order keeps nothing)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { chooseOrder } from "@inventory/data-table/QueryEdit.rules"
   *
   * const own = [PropertyOrdering.make({ property: PropertyApiName.make("sku") })]
   * pipe(TableQuery.empty, chooseOrder(own, own)).orderBy // => []
   * ```
   */
  (
    orderBy: ReadonlyArray<PropertyOrdering>,
    defaultOrder: ReadonlyArray<PropertyOrdering>
  ): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the new order and the table's own.
   *
   * **Example** (Another order is kept)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyOrdering } from "@beep/table-schema/Ordering"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { chooseOrder } from "@inventory/data-table/QueryEdit.rules"
   *
   * const own = [PropertyOrdering.make({ property: PropertyApiName.make("sku") })]
   * const byName = [PropertyOrdering.make({ property: PropertyApiName.make("name") })]
   * chooseOrder(TableQuery.empty, byName, own).orderBy // => byName
   * ```
   */
  (
    query: TableQuery,
    orderBy: ReadonlyArray<PropertyOrdering>,
    defaultOrder: ReadonlyArray<PropertyOrdering>
  ): TableQuery
} = dual(
  3,
  (
    query: TableQuery,
    orderBy: ReadonlyArray<PropertyOrdering>,
    defaultOrder: ReadonlyArray<PropertyOrdering>
  ): TableQuery =>
    withParts(query, {
      orderBy: Str.isEmpty(query.search) && sameOrder(orderBy, defaultOrder) ? A.empty() : orderBy
    })
)

/**
 * The sort menu's change of one key: the key on a property given another property or direction, in its place, as
 * today's `onSortUpdate`. A property already sorted elsewhere changes nothing (today's list never offers it).
 *
 * @category combinators
 */
export const updateSortKey: {
  /**
   * Data-last: the property sorted and the change first, for a pipe from the query.
   *
   * **Example** (Change a key's column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, updateSortKey } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = addSortKey(TableQuery.empty, PropertyApiName.make("name"))
   * const changed = pipe(query, updateSortKey(PropertyApiName.make("name"), { property: PropertyApiName.make("sku") }))
   * A.map(changed.orderBy, (ordering) => ordering.property) // => ["sku"]
   * ```
   */
  (
    property: PropertyApiName,
    next: { readonly property?: PropertyApiName; readonly direction?: SortDirection }
  ): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the property sorted and the change.
   *
   * **Example** (Change a key's direction)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, sortPriority, updateSortKey } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = PropertyApiName.make("name")
   * const changed = updateSortKey(addSortKey(TableQuery.empty, name), name, { direction: "Desc" })
   * sortPriority(changed, name) // => O.some({ index: 0, direction: "Desc" })
   * ```
   */
  (
    query: TableQuery,
    property: PropertyApiName,
    next: { readonly property?: PropertyApiName; readonly direction?: SortDirection }
  ): TableQuery
} = dual(
  3,
  (
    query: TableQuery,
    property: PropertyApiName,
    next: { readonly property?: PropertyApiName; readonly direction?: SortDirection }
  ): TableQuery =>
    O.exists(O.fromUndefinedOr(next.property), (other) => other !== property && O.isSome(indexOf(query, other)))
      ? query
      : withParts(query, {
          orderBy: A.map(query.orderBy, (ordering) => {
            // The property and direction given laid over the key's own.
            const changed = { property: ordering.property, direction: directionOf(ordering), ...next }
            return ordering.property === property ? key(changed.property, changed.direction) : ordering
          })
        })
)

/**
 * Turns the sort key at an index the other way, in its place.
 *
 * @category combinators
 */
export const reverseSortKey: {
  /**
   * Data-last: the index first, for a pipe from the query.
   *
   * **Example** (Turn the first key round)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, reverseSortKey, sortPriority } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = PropertyApiName.make("name")
   * sortPriority(pipe(addSortKey(TableQuery.empty, name), reverseSortKey(0)), name) // => O.some({ index: 0, direction: "Desc" })
   * ```
   */
  (index: number): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the index.
   *
   * **Example** (Turned twice it is smallest first again)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, reverseSortKey, sortPriority } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = PropertyApiName.make("name")
   * const twice = reverseSortKey(reverseSortKey(addSortKey(TableQuery.empty, name), 0), 0)
   * sortPriority(twice, name) // => O.some({ index: 0, direction: "Asc" })
   * ```
   */
  (query: TableQuery, index: number): TableQuery
} = dual(2, (query: TableQuery, index: number): TableQuery =>
  withParts(query, {
    orderBy: replaceAt(query.orderBy, index, (ordering) =>
      key(ordering.property, directionOf(ordering) === "Asc" ? "Desc" : "Asc")
    )
  })
)

/**
 * Removes the sort key at an index; the later keys move up.
 *
 * @category combinators
 */
export const removeSortKey: {
  /**
   * Data-last: the index first, for a pipe from the query.
   *
   * **Example** (Later keys move up)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, removeSortKey } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, addSortKey(PropertyApiName.make("name")), addSortKey(PropertyApiName.make("sku")))
   * A.map(pipe(query, removeSortKey(0)).orderBy, (ordering) => ordering.property) // => ["sku"]
   * ```
   */
  (index: number): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the index.
   *
   * **Example** (Remove the only key)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, removeSortKey } from "@inventory/data-table/QueryEdit.rules"
   *
   * removeSortKey(addSortKey(TableQuery.empty, PropertyApiName.make("name")), 0).orderBy // => []
   * ```
   */
  (query: TableQuery, index: number): TableQuery
} = dual(2, (query: TableQuery, index: number): TableQuery =>
  withParts(query, { orderBy: A.remove(query.orderBy, index) })
)

/**
 * Removes a column from the sort (the heading menu's "Remove sort").
 *
 * @category combinators
 */
export const removeSortOf: {
  /**
   * Data-last: the property first, for a pipe from the query.
   *
   * **Example** (Remove a heading's sort)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, removeSortOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = PropertyApiName.make("name")
   * pipe(addSortKey(TableQuery.empty, name), removeSortOf(name)).orderBy // => []
   * ```
   */
  (property: PropertyApiName): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the property.
   *
   * **Example** (A column not sorted changes nothing)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addSortKey, removeSortOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = addSortKey(TableQuery.empty, PropertyApiName.make("name"))
   * removeSortOf(query, PropertyApiName.make("sku")).orderBy.length // => 1
   * ```
   */
  (query: TableQuery, property: PropertyApiName): TableQuery
} = dual(2, (query: TableQuery, property: PropertyApiName): TableQuery =>
  withParts(query, { orderBy: A.filter(query.orderBy, (ordering) => ordering.property !== property) })
)

/**
 * Steps a column through the sort: not sorted, then smallest first (added last), then largest first in its place,
 * then not sorted.
 *
 * @category combinators
 */
export const cycleSort: {
  /**
   * Data-last: the property first, for a pipe of clicks.
   *
   * **Example** (Three clicks come back to no sort)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { cycleSort } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = PropertyApiName.make("name")
   * pipe(TableQuery.empty, cycleSort(name), cycleSort(name), cycleSort(name)).orderBy // => []
   * ```
   */
  (property: PropertyApiName): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the property.
   *
   * **Example** (The second click sorts largest first)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { cycleSort, sortPriority } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = PropertyApiName.make("name")
   * sortPriority(cycleSort(cycleSort(TableQuery.empty, name), name), name) // => O.some({ index: 0, direction: "Desc" })
   * ```
   */
  (query: TableQuery, property: PropertyApiName): TableQuery
} = dual(2, (query: TableQuery, property: PropertyApiName): TableQuery =>
  O.match(sortPriority(query, property), {
    onNone: () => addSortKey(query, property),
    onSome: ({ index, direction }) => (direction === "Asc" ? reverseSortKey(query, index) : removeSortKey(query, index))
  })
)

// -----------------------------------------------------------------------------
// The search
// -----------------------------------------------------------------------------

const searchLimit = 200

/**
 * Sets the search box's words, cut at 200 characters (the Items page's limit, which the query holds).
 *
 * @category combinators
 */
export const setSearch: {
  /**
   * Data-last: the words first, for a pipe from the query.
   *
   * **Example** (Search for a word)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setSearch } from "@inventory/data-table/QueryEdit.rules"
   *
   * pipe(TableQuery.empty, setSearch("bolt")).search // => "bolt"
   * ```
   */
  (text: string): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query and the words.
   *
   * **Example** (Words past 200 characters are cut)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setSearch } from "@inventory/data-table/QueryEdit.rules"
   *
   * setSearch(TableQuery.empty, Str.repeat(250)("x")).search.length // => 200
   * ```
   */
  (query: TableQuery, text: string): TableQuery
} = dual(2, (query: TableQuery, text: string): TableQuery =>
  withParts(query, { search: Str.takeLeft(text, searchLimit) })
)

// -----------------------------------------------------------------------------
// What the filter popup offers
// -----------------------------------------------------------------------------

/**
 * The kind of column a property is, for its comparisons and their words: a property that lists its values is a
 * `Select` (today's select variant), else its data type's kind.
 *
 * @category getters
 */
export const conditionKindOf = (definition: PropertyDefinition): ConditionKind =>
  O.isSome(definition.options)
    ? "Select"
    : PropertyType.matchOrElse(
        definition.dataType,
        {
          Boolean: (): ConditionKind => "Boolean",
          String: (): ConditionKind => "Text",
          Date: (): ConditionKind => "Date",
          Timestamp: (): ConditionKind => "Date",
          // A list of groups of fields has no value a person can pick: it is said empty or not, as a group is.
          Array: ({ elementType }): ConditionKind => (PropertyType.guards.Struct(elementType) ? "Fields" : "List"),
          Struct: (): ConditionKind => "Fields"
        },
        (): ConditionKind => "Number"
      )

// The inputs that let a column offer an operator: a column offers it when its kit entry gives one of them.
const inputsFor: R.ReadonlyRecord<ConditionOperator, ReadonlyArray<FilterInput>> = {
  Is: ["Exact", "Toggle"],
  IsNot: ["Exact", "Toggle"],
  Contains: ["Text"],
  DoesNotContain: ["Text"],
  StartsWith: ["Text"],
  EndsWith: ["Text"],
  Lt: ["Range", "DateRange"],
  Lte: ["Range", "DateRange"],
  Gt: ["Range", "DateRange"],
  Gte: ["Range", "DateRange"],
  Between: ["Range", "DateRange"],
  IsAnyOf: ["Facet"],
  IsNoneOf: ["Facet"],
  HasAnyOf: ["Contains"],
  HasAllOf: ["Contains"],
  HasNoneOf: ["Contains"],
  IsNotSet: ["Blank"],
  IsSet: ["Blank"]
}

/**
 * The operators a column offers, in today's order for its kind, each one its kit entry gives an input for. "Is empty"
 * and "is not empty" are offered on every kind today offers them on, a required column too (today's table does). The
 * kind is the property's own unless a screen says otherwise (today's Items lists the unit's values, `variant:
 * "select"`).
 *
 * @category getters
 */
export const operatorsFor = (
  column: Pick<ResolvedColumn<never>, "filters" | "property">
): ReadonlyArray<ConditionOperator> => operatorsAs(column, conditionKindOf(column.property.definition))

/**
 * The operators a column offers when a screen reads it as another kind than its property's own: today's Items lists
 * the unit's values (`variant: "select"`), so the unit offers "has any of" where its text would offer "contains".
 *
 * @category getters
 */
export const operatorsAs: {
  /**
   * Data-last: the kind first, for asking it of each column.
   *
   * **Example** (A number column with a range offers the bounds)
   *
   * ```ts
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { operatorsAs } from "@inventory/data-table/QueryEdit.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * operatorsAs("Number")({ property: quantity, filters: ["Range"] }) // => ["Lt", "Lte", "Gt", "Gte", "Between"]
   * ```
   */
  (
    kind: ConditionKind
  ): (column: Pick<ResolvedColumn<never>, "filters" | "property">) => ReadonlyArray<ConditionOperator>
  /**
   * Data-first: the column and the kind it is read as.
   *
   * **Example** (A unit read as a list of values)
   *
   * ```ts
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { operatorsAs } from "@inventory/data-table/QueryEdit.rules"
   *
   * const unit = { name: "unit", definition: PropertyDefinition.make({ dataType: StringType.make({}) }) }
   * operatorsAs({ property: unit, filters: ["Facet", "Blank"] }, "Select") // => ["IsAnyOf", "IsNoneOf", "IsNotSet", "IsSet"]
   * ```
   */
  (column: Pick<ResolvedColumn<never>, "filters" | "property">, kind: ConditionKind): ReadonlyArray<ConditionOperator>
} = dual(
  2,
  (
    column: Pick<ResolvedColumn<never>, "filters" | "property">,
    kind: ConditionKind
  ): ReadonlyArray<ConditionOperator> =>
    A.filter(operatorOrder[kind], (operator: ConditionOperator) =>
      A.some(inputsFor[operator], (input) => A.contains(column.filters, input))
    )
)

// The data types whose operand is written as the text typed: their digits or their day are kept exactly.
const isKeptAsText = S.is(PropertyTypeKind.pick(["Decimal", "Long", "Date", "Timestamp", "String"]))

/**
 * Reads what a person typed as the operand of a column: decoded by the port's codec for the column's data type
 * (through a list to its elements), then written in the family the port's policy takes. A decimal, a long, a day and
 * a timestamp stay text (so "4.50" keeps its digits); the other numbers become numbers (a float rounded to single
 * precision, as it is held); a yes or no a boolean. Fails
 * with the data type it could not be read as ("21.5" on a whole number, "4.5x" on a decimal, nothing typed).
 *
 * @category converting
 */
export const operandOf: {
  /**
   * Data-last: what was typed first, for reading it as each column's value.
   *
   * **Example** (A text is read without the spaces around it)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as O from "effect/Option"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { operandOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const name = { name: "name", definition: PropertyDefinition.make({ dataType: StringType.make({}) }) }
   * Result.getSuccess(operandOf(" Bolt ")({ property: name })) // => O.some("Bolt")
   * ```
   */
  (typed: string): (column: { readonly property: PropertyDescription }) => Result.Result<ScalarValue, PropertyTypeKind>
  /**
   * Data-first: the column and what was typed.
   *
   * **Example** (A whole number does not read a fraction)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { operandOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * Result.getFailure(operandOf({ property: quantity }, "21.5")) // => O.some("Integer")
   * ```
   */
  (column: { readonly property: PropertyDescription }, typed: string): Result.Result<ScalarValue, PropertyTypeKind>
} = dual(
  2,
  (column: { readonly property: PropertyDescription }, typed: string): Result.Result<ScalarValue, PropertyTypeKind> => {
    const type = column.property.definition.dataType
    const tag = operandType(type).type
    const decodedFrom = (text: string): Result.Result<ScalarValue, PropertyTypeKind> =>
      pipe(
        S.decodeResult(operandCodec(type))(text),
        Result.mapError(() => tag),
        Result.flatMap((decoded): Result.Result<ScalarValue, PropertyTypeKind> =>
          isKeptAsText(tag)
            ? Result.succeed(text)
            : P.isNumber(decoded)
              ? // A float holds single precision: 1.1 typed is the float its cell reads as 1.1.
                Result.succeed(PropertyTypeKind.is.Float(tag) ? Math.fround(decoded) : decoded)
              : P.isBoolean(decoded)
                ? Result.succeed(decoded)
                : Result.fail(tag)
        )
      )
    // The operand is read without the spaces around it; a box of spaces holds none.
    return O.match(readTrimmed(typed), {
      onNone: () => Result.fail(tag),
      onSome: (text) => (Str.isEmpty(text) ? Result.fail(tag) : decodedFrom(text))
    })
  }
)

// -----------------------------------------------------------------------------
// The filter popup's draft
// -----------------------------------------------------------------------------

export type DraftProblem = Data.TaggedEnum<{
  readonly Unreadable: { readonly kind: PropertyTypeKind; readonly index: number }
  readonly NoneChosen: {}
  readonly OneEnd: {}
  readonly Reversed: {}
}>

/**
 * Why the filter popup's draft writes no condition yet: a value its column cannot read (with the data type, so the
 * popup can say "Type a whole number", and which of the values it is), no value chosen of a list, one end of a range
 * left empty, or a range whose start is after its end (never swapped silently: the person's values are theirs).
 *
 * **Details**
 *
 * The value holds each case's constructor and the matchers.
 *
 * @category constructors
 */
export const DraftProblem = Data.taggedEnum<DraftProblem>()

const isNoValue = S.is(NoValueOperator)
const isOneValue = S.is(OneValueOperator)
const isTwoValue = S.is(TwoValueOperator)

// Whether a range's two read ends are in order (a start equal to its end is one value). A range is offered only on
// numbers and days, which no language orders differently, so English serves. Ends the codec cannot read are
// left to the interpreter, which refuses them.
const inOrder: {
  (from: ScalarValue, to: ScalarValue): (column: { readonly property: PropertyDescription }) => boolean
  (column: { readonly property: PropertyDescription }, from: ScalarValue, to: ScalarValue): boolean
} = dual(3, (column: { readonly property: PropertyDescription }, from: ScalarValue, to: ScalarValue): boolean => {
  const type = column.property.definition.dataType
  const decode = S.decodeUnknownResult(operandCodec(type))
  return O.match(sortable(operandType(type), readerTags.english), {
    onNone: () => true,
    onSome: (scalar) =>
      Result.match(Result.all([decode(from), decode(to)]), {
        onFailure: () => true,
        onSuccess: ([start, end]) => scalar.order(start, end) <= 0
      })
  })
})

/**
 * The condition the filter popup's draft says: each value it needs read by {@link operandOf}, in order, the first
 * that cannot be read named. Text a list leaves unchosen is dropped; a range needs both ends.
 *
 * @category constructors
 */
export const conditionOfDraft: {
  /**
   * Data-last: the operator and what was typed first, for reading the draft of each column.
   *
   * **Example** (A range needs both ends)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { conditionOfDraft } from "@inventory/data-table/QueryEdit.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const draft = conditionOfDraft("Between", ["10", ""])({ property: quantity })
   * pipe(draft, Result.getFailure, O.map((problem) => problem._tag)) // => O.some("OneEnd")
   * ```
   */
  (
    operator: ConditionOperator,
    typed: ReadonlyArray<string>
  ): (column: { readonly property: PropertyDescription }) => Result.Result<Condition, DraftProblem>
  /**
   * Data-first: the column, the operator and what was typed.
   *
   * **Example** (One bound makes one condition)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { conditionOfDraft } from "@inventory/data-table/QueryEdit.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const draft = conditionOfDraft({ property: quantity }, "Gt", ["10"])
   * pipe(draft, Result.getSuccess, O.map((condition) => condition._tag)) // => O.some("One")
   * ```
   */
  (
    column: { readonly property: PropertyDescription },
    operator: ConditionOperator,
    typed: ReadonlyArray<string>
  ): Result.Result<Condition, DraftProblem>
} = dual(
  3,
  (
    column: { readonly property: PropertyDescription },
    operator: ConditionOperator,
    typed: ReadonlyArray<string>
  ): Result.Result<Condition, DraftProblem> => {
    const property = PropertyApiName.make(column.property.name)
    // The value typed at a place, read as the column's data type; a missing one is empty text, which no column reads.
    const at = (index: number) =>
      A.get(typed, index).pipe(
        O.match({ onNone: () => operandOf(column, ""), onSome: (text) => operandOf(column, text) }),
        Result.mapError((kind) => DraftProblem.Unreadable({ kind, index }))
      )
    const isEmptyAt = (index: number) => O.match(A.get(typed, index), { onNone: () => true, onSome: isBlankText })
    if (isNoValue(operator)) {
      return Result.succeed(Condition.cases.None.make({ property, operator }))
    }
    if (isOneValue(operator)) {
      return Result.map(at(0), (value) => Condition.cases.One.make({ property, operator, value }))
    }
    if (isTwoValue(operator)) {
      return isEmptyAt(0) !== isEmptyAt(1)
        ? Result.fail(DraftProblem.OneEnd())
        : Result.flatMap(Result.all([at(0), at(1)]), ([from, to]) =>
            inOrder(column, from, to)
              ? Result.succeed(Condition.cases.Two.make({ property, operator, from, to }))
              : Result.fail(DraftProblem.Reversed())
          )
    }
    const chosen = A.filter(typed, (text) => !isBlankText(text))
    return Result.flatMap(
      Result.all(
        A.map(chosen, (text, index) =>
          Result.mapError(operandOf(column, text), (kind) => DraftProblem.Unreadable({ kind, index }))
        )
      ),
      (values) =>
        A.isReadonlyArrayNonEmpty(values)
          ? Result.succeed(Condition.cases.Several.make({ property, operator, values }))
          : Result.fail(DraftProblem.NoneChosen())
    )
  }
)

/**
 * Writes the popup's filter: a new chip at the end, or in place of the chip it was opened from.
 *
 * @category combinators
 */
export const applyCondition: {
  /**
   * Data-last: the chip being edited and the filter first, for a pipe from the query.
   *
   * **Example** (A new chip goes at the end)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { applyCondition, conditionsOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = pipe(TableQuery.empty, applyCondition(O.none(), FilterBehavior.eq("name", "Bolt")))
   * conditionsOf(query).length // => 1
   * ```
   */
  (editing: O.Option<number>, filter: ObjectFilter): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the chip being edited and the filter.
   *
   * **Example** (An edited chip is replaced in its place)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { addCondition, applyCondition, conditionsOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = addCondition(TableQuery.empty, FilterBehavior.eq("name", "Bolt"))
   * conditionsOf(applyCondition(query, O.some(0), FilterBehavior.eq("name", "Nut"))).length // => 1
   * ```
   */
  (query: TableQuery, editing: O.Option<number>, filter: ObjectFilter): TableQuery
} = dual(3, (query: TableQuery, editing: O.Option<number>, filter: ObjectFilter): TableQuery =>
  O.match(editing, {
    onNone: () => addCondition(query, filter),
    onSome: (index) => replaceCondition(query, index, filter)
  })
)
