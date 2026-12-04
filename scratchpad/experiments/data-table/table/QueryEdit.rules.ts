/**
 * The toolbar's edits of a table's query, pure: the filter bar's chips read from the port's tree and written back to
 * it, the sort keys of the heading menu and the Sort menu, and the search box's words. Each takes a query and gives
 * the next one; the atom of the query is set with them.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import * as Filter from "../core/Filter/index.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { PropertyOrdering } from "../core/Ordering/Ordering.model.ts"
import type { SortDirection } from "../core/Ordering/Ordering.model.ts"
import { operandCodec, operandType } from "../core/Property/Property.behavior.ts"
import type { PropertyDefinition } from "../core/Property/Property.model.ts"
import type { ScalarValue } from "../core/Value/Value.model.ts"
import { Condition } from "./Condition.ts"
import type { ConditionOperator, Join } from "./Condition.ts"
import type { PropertyDescription } from "./Metadata.ts"
import type { FilterInput } from "./Offers.ts"
import type { ResolvedColumn } from "./Resolve.ts"
import { TableQuery } from "./TableQuery.ts"

type ObjectFilter = Filter.ObjectFilter
type PropertyTable = Readonly<Record<PropertyApiName, PropertyDefinition>>

const withParts = (
  query: TableQuery,
  parts: {
    readonly where?: O.Option<ObjectFilter>
    readonly orderBy?: ReadonlyArray<PropertyOrdering>
    readonly search?: string
  }
): TableQuery =>
  TableQuery.make({
    where: parts.where ?? query.where,
    orderBy: parts.orderBy ?? query.orderBy,
    search: parts.search ?? query.search
  })

// -----------------------------------------------------------------------------
// A condition and the tree
// -----------------------------------------------------------------------------

type Write = (property: PropertyApiName, values: ReadonlyArray<ScalarValue>) => O.Option<ObjectFilter>

const none =
  (make: (property: PropertyApiName) => ObjectFilter): Write =>
  (property, values) =>
    A.isReadonlyArrayEmpty(values) ? O.some(make(property)) : O.none()

const one =
  (make: (property: PropertyApiName, value: ScalarValue) => ObjectFilter): Write =>
  (property, values) =>
    values.length === 1 ? O.map(A.head(values), (value) => make(property, value)) : O.none()

const two =
  (make: (property: PropertyApiName, from: ScalarValue, to: ScalarValue) => ObjectFilter): Write =>
  (property, values) =>
    values.length === 2
      ? O.zipWith(A.get(values, 0), A.get(values, 1), (from, to) => make(property, from, to))
      : O.none()

const several =
  (make: (property: PropertyApiName, values: ReadonlyArray<ScalarValue>) => ObjectFilter): Write =>
  (property, values) =>
    A.isReadonlyArrayNonEmpty(values) ? O.some(make(property, values)) : O.none()

const between = (property: PropertyApiName, from: ScalarValue, to: ScalarValue): ObjectFilter =>
  Filter.every([Filter.gte(property, from), Filter.lte(property, to)])

// The shape of the port's tree each operator writes. "is any of" with no value would keep every row (the port's
// gotcha), so it, and any other count of values its operator does not take, writes nothing.
const writers: { readonly [K in ConditionOperator]: Write } = {
  Contains: one(Filter.containsText),
  StartsWith: one(Filter.startsWith),
  EndsWith: one(Filter.endsWith),
  IsAnyOf: several(Filter.oneOf),
  IsNoneOf: several((property, values) => Filter.not(Filter.oneOf(property, values))),
  Between: two(between),
  AtLeast: one(Filter.gte),
  AtMost: one(Filter.lte),
  OnOrAfter: one(Filter.gte),
  OnOrBefore: one(Filter.lte),
  DateBetween: two(between),
  Is: one(Filter.eq),
  Has: one(Filter.contains),
  IsNotSet: none(Filter.isNull),
  IsSet: none(Filter.isNotNull)
}

/**
 * The port's filter a condition writes: "contains" a `ContainsText` leaf, "is any of" an `In`, "is none of" a `Not`
 * of an `In`, "is between" an `And` of `Gte` and `Lte`, "is set" an `IsNull(false)`. None when the values do not fit
 * the operator (one for most, two for a range, at least one for a list, none for "is set").
 *
 * @category rules
 */
export const toFilter = (condition: Condition): O.Option<ObjectFilter> =>
  writers[condition.operator](condition.property, condition.values)

const isDay = (properties: PropertyTable, property: PropertyApiName): boolean =>
  pipe(
    R.get(properties, property),
    O.exists((definition) => {
      const type = operandType(definition.dataType).type
      return type === "Date" || type === "Timestamp"
    })
  )

const byName = (filter: Filter.PropertyFilter): O.Option<PropertyApiName> =>
  filter.property.type === "Property" ? O.some(filter.property.apiName) : O.none()

const condition = (property: PropertyApiName, operator: ConditionOperator, values: ReadonlyArray<ScalarValue>) =>
  Condition.make({ property, operator, values })

const leaf = (
  filter: Filter.PropertyFilter,
  operator: ConditionOperator,
  values: ReadonlyArray<ScalarValue>
): O.Option<Condition> => O.map(byName(filter), (property) => condition(property, operator, values))

const isGte = Filter.ObjectFilter.guards.Gte
const isLte = Filter.ObjectFilter.guards.Lte
const isIn = Filter.ObjectFilter.guards.In

/**
 * The condition a filter is, read back for the chip: the exact inverse of {@link toFilter}. A range or a bound on a
 * day reads as a day's ("is on or after"), elsewhere as a number's ("is at least"), so the properties are needed.
 * None for a shape the filter bar cannot edit (a strict bound, a field of a struct, a nest): its chip says it in
 * general words and offers only Remove.
 *
 * @category rules
 */
export const fromFilter: {
  (properties: PropertyTable): (filter: ObjectFilter) => O.Option<Condition>
  (filter: ObjectFilter, properties: PropertyTable): O.Option<Condition>
} = dual(2, (filter: ObjectFilter, properties: PropertyTable): O.Option<Condition> => {
  const day = (property: Filter.PropertyFilter) =>
    O.exists(byName(property), (name) => isDay(properties, name))
  return Filter.ObjectFilter.matchOrElse(
    filter,
    {
      ContainsText: (found) => leaf(found, "Contains", [found.value]),
      StartsWith: (found) => leaf(found, "StartsWith", [found.value]),
      EndsWith: (found) => leaf(found, "EndsWith", [found.value]),
      In: (found) => (A.isReadonlyArrayNonEmpty(found.value) ? leaf(found, "IsAnyOf", found.value) : O.none()),
      Gte: (found) => leaf(found, day(found) ? "OnOrAfter" : "AtLeast", [found.value]),
      Lte: (found) => leaf(found, day(found) ? "OnOrBefore" : "AtMost", [found.value]),
      Eq: (found) => leaf(found, "Is", [found.value]),
      Contains: (found) => leaf(found, "Has", [found.value]),
      IsNull: (found) => leaf(found, found.value ? "IsNotSet" : "IsSet", []),
      Not: ({ filter: inner }) =>
        isIn(inner) && A.isReadonlyArrayNonEmpty(inner.value) ? leaf(inner, "IsNoneOf", inner.value) : O.none(),
      And: ({ filters }) =>
        pipe(
          O.zipWith(A.get(filters, 0), A.get(filters, 1), (low, high) => ({ low, high })),
          O.filter(() => filters.length === 2),
          O.flatMap(({ low, high }) =>
            isGte(low) && isLte(high)
              ? pipe(
                  O.zipWith(byName(low), byName(high), (from, to) => ({ from, to })),
                  O.filter(({ from, to }) => from === to),
                  O.map(({ from }) =>
                    condition(from, isDay(properties, from) ? "DateBetween" : "Between", [low.value, high.value])
                  )
                )
              : O.none()
          )
        )
    },
    () => O.none<Condition>()
  )
})

// -----------------------------------------------------------------------------
// The chips
// -----------------------------------------------------------------------------

const isAnd = Filter.ObjectFilter.guards.And
const isOr = Filter.ObjectFilter.guards.Or

/**
 * The chips of a query: the children of its top `And` or `Or`, or the one filter when it is neither, or none.
 *
 * @category rules
 */
export const conditionsOf = (query: TableQuery): ReadonlyArray<ObjectFilter> =>
  O.match(query.where, {
    onNone: A.empty<ObjectFilter>,
    onSome: (where) => (isAnd(where) || isOr(where) ? where.filters : A.of(where))
  })

/**
 * How a query's chips join: "Or" when its top is an `Or`, "And" otherwise.
 *
 * @category rules
 */
export const joinOf = (query: TableQuery): Join => (O.exists(query.where, isOr) ? "Or" : "And")

// Whenever there is a chip, the tree is the join of the chips, even of one, so the join the person chose survives
// the chips coming and going; with none it is no filter, so an empty `And` (refused by the port) never arises.
const withChips = (query: TableQuery, join: Join, chips: ReadonlyArray<ObjectFilter>): TableQuery =>
  withParts(query, {
    where: A.isReadonlyArrayEmpty(chips)
      ? O.none()
      : O.some(join === "Or" ? Filter.some(chips) : Filter.every(chips))
  })

/**
 * Adds a chip at the end, under the query's join.
 *
 * @category rules
 */
export const addCondition: {
  (filter: ObjectFilter): (query: TableQuery) => TableQuery
  (query: TableQuery, filter: ObjectFilter): TableQuery
} = dual(
  2,
  (query: TableQuery, filter: ObjectFilter): TableQuery =>
    withChips(query, joinOf(query), A.append(conditionsOf(query), filter))
)

/**
 * Replaces the chip at an index, the others and the join kept. An index with no chip changes nothing.
 *
 * @category rules
 */
export const replaceCondition: {
  (index: number, filter: ObjectFilter): (query: TableQuery) => TableQuery
  (query: TableQuery, index: number, filter: ObjectFilter): TableQuery
} = dual(
  3,
  (query: TableQuery, index: number, filter: ObjectFilter): TableQuery =>
    O.match(A.replace(conditionsOf(query), index, filter), {
      onNone: () => query,
      onSome: (chips) => withChips(query, joinOf(query), chips)
    })
)

/**
 * Removes the chip at an index, the others and the join kept; the last one gone leaves no filter.
 *
 * @category rules
 */
export const removeCondition: {
  (index: number): (query: TableQuery) => TableQuery
  (query: TableQuery, index: number): TableQuery
} = dual(
  2,
  (query: TableQuery, index: number): TableQuery =>
    withChips(query, joinOf(query), A.remove(conditionsOf(query), index))
)

/**
 * Sets how the chips join, the chips kept.
 *
 * @category rules
 */
export const setJoin: {
  (join: Join): (query: TableQuery) => TableQuery
  (query: TableQuery, join: Join): TableQuery
} = dual(2, (query: TableQuery, join: Join): TableQuery => withChips(query, join, conditionsOf(query)))

/**
 * Removes every chip; the sort and the search are kept.
 *
 * @category rules
 */
export const clearFilters = (query: TableQuery): TableQuery => withParts(query, { where: O.none() })

// -----------------------------------------------------------------------------
// The sort
// -----------------------------------------------------------------------------

const directionOf = (ordering: PropertyOrdering): SortDirection => O.getOrElse(ordering.direction, () => "Asc")

const key = (property: PropertyApiName, direction: SortDirection): PropertyOrdering =>
  PropertyOrdering.make({ property, direction: O.some(direction) })

// The keys with the one at an index changed; an index with no key changes nothing.
const replaceAt = (
  orderBy: ReadonlyArray<PropertyOrdering>,
  index: number,
  change: (ordering: PropertyOrdering) => PropertyOrdering
): ReadonlyArray<PropertyOrdering> => O.getOrElse(A.modify(orderBy, index, change), () => orderBy)

const indexOf = (query: TableQuery, property: PropertyApiName): O.Option<number> =>
  A.findFirstIndex(query.orderBy, (ordering) => ordering.property === property)

/**
 * Where a column stands in the sort, and which way: none when it does not sort the rows.
 *
 * @category rules
 */
export const sortPriority: {
  (property: PropertyApiName): (query: TableQuery) => O.Option<{ readonly index: number; readonly direction: SortDirection }>
  (query: TableQuery, property: PropertyApiName): O.Option<{ readonly index: number; readonly direction: SortDirection }>
} = dual(2, (query: TableQuery, property: PropertyApiName) =>
  O.flatMap(indexOf(query, property), (index) =>
    O.map(A.get(query.orderBy, index), (ordering) => ({ index, direction: directionOf(ordering) }))
  )
)

// PROVISIONAL R19 (asked of Benjamin): the heading menu's sort turns a column already sorting the rows the asked way,
// keeping its place; on any other column it replaces the sort with that one column, as a spreadsheet does. Further
// keys come from the Sort menu's "Then sort by".
/**
 * The heading menu's sort: a column already in the sort takes the direction in its place; any other replaces the
 * sort with itself alone.
 *
 * @category rules
 */
export const sortOnly: {
  (property: PropertyApiName, direction: SortDirection): (query: TableQuery) => TableQuery
  (query: TableQuery, property: PropertyApiName, direction: SortDirection): TableQuery
} = dual(
  3,
  (query: TableQuery, property: PropertyApiName, direction: SortDirection): TableQuery =>
    withParts(query, {
      orderBy: O.match(indexOf(query, property), {
        onNone: () => A.of(key(property, direction)),
        onSome: (index) => replaceAt(query.orderBy, index, () => key(property, direction))
      })
    })
)

/**
 * The Sort menu's "Then sort by": a column added last, smallest first. A column already in the sort changes nothing.
 *
 * @category rules
 */
export const addSortKey: {
  (property: PropertyApiName): (query: TableQuery) => TableQuery
  (query: TableQuery, property: PropertyApiName): TableQuery
} = dual(
  2,
  (query: TableQuery, property: PropertyApiName): TableQuery =>
    O.isSome(indexOf(query, property))
      ? query
      : withParts(query, { orderBy: A.append(query.orderBy, key(property, "Asc")) })
)

/**
 * Turns the sort key at an index the other way, in its place.
 *
 * @category rules
 */
export const reverseSortKey: {
  (index: number): (query: TableQuery) => TableQuery
  (query: TableQuery, index: number): TableQuery
} = dual(
  2,
  (query: TableQuery, index: number): TableQuery =>
    withParts(query, {
      orderBy: replaceAt(query.orderBy, index, (ordering) =>
        key(ordering.property, directionOf(ordering) === "Asc" ? "Desc" : "Asc")
      )
    })
)

/**
 * Removes the sort key at an index; the later keys move up.
 *
 * @category rules
 */
export const removeSortKey: {
  (index: number): (query: TableQuery) => TableQuery
  (query: TableQuery, index: number): TableQuery
} = dual(
  2,
  (query: TableQuery, index: number): TableQuery => withParts(query, { orderBy: A.remove(query.orderBy, index) })
)

/**
 * Removes a column from the sort (the heading menu's "Remove sort").
 *
 * @category rules
 */
export const removeSortOf: {
  (property: PropertyApiName): (query: TableQuery) => TableQuery
  (query: TableQuery, property: PropertyApiName): TableQuery
} = dual(
  2,
  (query: TableQuery, property: PropertyApiName): TableQuery =>
    withParts(query, { orderBy: A.filter(query.orderBy, (ordering) => ordering.property !== property) })
)

/**
 * Steps a column through the sort: not sorted, then smallest first (added last), then largest first in its place,
 * then not sorted.
 *
 * @category rules
 */
export const cycleSort: {
  (property: PropertyApiName): (query: TableQuery) => TableQuery
  (query: TableQuery, property: PropertyApiName): TableQuery
} = dual(
  2,
  (query: TableQuery, property: PropertyApiName): TableQuery =>
    O.match(sortPriority(query, property), {
      onNone: () => addSortKey(query, property),
      onSome: ({ index, direction }) =>
        direction === "Asc" ? reverseSortKey(query, index) : removeSortKey(query, index)
    })
)

// -----------------------------------------------------------------------------
// The search
// -----------------------------------------------------------------------------

const searchLimit = 200

/**
 * Sets the search box's words, cut at 200 characters (the Items page's limit, which the query holds).
 *
 * @category rules
 */
export const setSearch: {
  (text: string): (query: TableQuery) => TableQuery
  (query: TableQuery, text: string): TableQuery
} = dual(
  2,
  (query: TableQuery, text: string): TableQuery => withParts(query, { search: Str.takeLeft(text, searchLimit) })
)

// -----------------------------------------------------------------------------
// What the filter popup offers
// -----------------------------------------------------------------------------

// PROVISIONAL R20 and R21: a facet ("is any of") is offered only where the property lists its values (values read
// from the rows, with counts, are slice 3), and "is not set" only where a blank can occur.
const offered: { readonly [I in FilterInput]: (definition: PropertyDefinition) => ReadonlyArray<ConditionOperator> } =
  {
    Text: () => ["Contains", "StartsWith", "EndsWith"],
    Facet: (definition) => (O.isSome(definition.options) ? ["IsAnyOf", "IsNoneOf"] : []),
    Range: () => ["Between", "AtLeast", "AtMost"],
    DateRange: () => ["OnOrAfter", "OnOrBefore", "DateBetween"],
    Toggle: () => ["Is"],
    Contains: () => ["Has"],
    Blank: (definition) =>
      definition.presence !== "Required" || definition.dataType.type === "Array" ? ["IsNotSet", "IsSet"] : []
  }

/**
 * The operators the filter popup offers on a column, in the order of the column's filter inputs.
 *
 * @category rules
 */
export const operatorsFor = (
  column: Pick<ResolvedColumn<never>, "filters" | "property">
): ReadonlyArray<ConditionOperator> =>
  A.flatMap(column.filters, (input) => offered[input](column.property.definition))

/**
 * Reads what a person typed as the operand of a column: decoded by the port's codec for the column's data type
 * (through a list to its elements), then written in the family the port's policy takes. A decimal, a long, a day and
 * a timestamp stay text (so "4.50" keeps its digits); the other numbers become numbers; a yes or no a boolean. Fails
 * with the data type it could not be read as ("21.5" on a whole number, "4.5x" on a decimal, nothing typed).
 *
 * @category rules
 */
export const operandOf: {
  (typed: string): (column: { readonly property: PropertyDescription }) => Result.Result<ScalarValue, PropertyTypeKind>
  (column: { readonly property: PropertyDescription }, typed: string): Result.Result<ScalarValue, PropertyTypeKind>
} = dual(
  2,
  (column: { readonly property: PropertyDescription }, typed: string): Result.Result<ScalarValue, PropertyTypeKind> => {
    const type = column.property.definition.dataType
    const tag = operandType(type).type
    const text = Str.trim(typed)
    if (Str.isEmpty(text)) {
      return Result.fail(tag)
    }
    return pipe(
      S.decodeResult(operandCodec(type))(text),
      Result.mapError(() => tag),
      Result.flatMap((decoded): Result.Result<ScalarValue, PropertyTypeKind> =>
        tag === "Decimal" || tag === "Long" || tag === "Date" || tag === "Timestamp" || tag === "String"
          ? Result.succeed(text)
          : P.isNumber(decoded) || P.isBoolean(decoded)
            ? Result.succeed(decoded)
            : Result.fail(tag)
      )
    )
  }
)

// -----------------------------------------------------------------------------
// The filter popup's draft
// -----------------------------------------------------------------------------

/**
 * Why the filter popup's draft writes no condition yet: a value its column cannot read (with the data type, so the
 * popup can say "Type a whole number", and which of the values it is), no value chosen of a list, or one end of a
 * range left empty.
 *
 * @category models
 */
export type DraftProblem = Data.TaggedEnum<{
  Unreadable: { readonly kind: PropertyTypeKind; readonly index: number }
  NoneChosen: {}
  OneEnd: {}
}>

/**
 * Constructors and matchers of {@link DraftProblem}.
 *
 * @category constructors
 */
export const DraftProblem = Data.taggedEnum<DraftProblem>()

/**
 * How many values each operator takes from the popup: none ("is set"), one, both ends of a range, or one or more
 * chosen from a list.
 *
 * @category data
 */
export const operatorArity = {
  Contains: "One",
  StartsWith: "One",
  EndsWith: "One",
  IsAnyOf: "Several",
  IsNoneOf: "Several",
  Between: "Two",
  AtLeast: "One",
  AtMost: "One",
  OnOrAfter: "One",
  OnOrBefore: "One",
  DateBetween: "Two",
  Is: "One",
  Has: "One",
  IsNotSet: "None",
  IsSet: "None"
} as const satisfies { readonly [K in ConditionOperator]: "None" | "One" | "Two" | "Several" }

/**
 * The condition the filter popup's draft says: each value it needs read by {@link operandOf}, in order, the first
 * that cannot be read named. Text a list leaves unchosen is dropped; a range needs both ends.
 *
 * @category rules
 */
export const conditionOfDraft: {
  (
    operator: ConditionOperator,
    typed: ReadonlyArray<string>
  ): (column: { readonly property: PropertyDescription }) => Result.Result<Condition, DraftProblem>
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
    const arity = operatorArity[operator]
    const given = arity === "Several" ? A.filter(typed, (text) => Str.isNonEmpty(Str.trim(text))) : typed
    // The values the operator takes, in order: a missing one is empty text, which no column reads.
    const first = (count: number) => A.makeBy(count, (index) => O.getOrElse(A.get(given, index), () => ""))
    const needed: ReadonlyArray<string> =
      arity === "None" ? [] : arity === "One" ? first(1) : arity === "Two" ? first(2) : given
    if (arity === "Several" && A.isReadonlyArrayEmpty(needed)) {
      return Result.fail(DraftProblem.NoneChosen())
    }
    const blank = A.filter(needed, (text) => Str.isEmpty(Str.trim(text))).length
    if (arity === "Two" && blank === 1) {
      return Result.fail(DraftProblem.OneEnd())
    }
    const read = A.map(needed, (text, index) =>
      Result.mapError(operandOf(column, text), (kind) => DraftProblem.Unreadable({ kind, index }))
    )
    return Result.map(Result.all(read), (values) =>
      Condition.make({ property: PropertyApiName.make(column.property.name), operator, values })
    )
  }
)

/**
 * Writes the popup's filter: a new chip at the end, or in place of the chip it was opened from.
 *
 * @category rules
 */
export const applyCondition: {
  (editing: O.Option<number>, filter: ObjectFilter): (query: TableQuery) => TableQuery
  (query: TableQuery, editing: O.Option<number>, filter: ObjectFilter): TableQuery
} = dual(
  3,
  (query: TableQuery, editing: O.Option<number>, filter: ObjectFilter): TableQuery =>
    O.match(editing, {
      onNone: () => addCondition(query, filter),
      onSome: (index) => replaceCondition(query, index, filter)
    })
)
