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

import { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import * as Filter from "../core/Filter/index.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { PropertyOrdering } from "../core/Ordering/Ordering.model.ts"
import type { SortDirection } from "../core/Ordering/Ordering.model.ts"
import { operandCodec, operandType } from "../core/Property/Property.behavior.ts"
import type { PropertyDefinition } from "../core/Property/Property.model.ts"
import { PropertySelector, PropertyType } from "../core/Property/Property.model.ts"
import type { ScalarValue } from "../core/Value/Value.model.ts"
import {
  Condition,
  NoValueOperator,
  OneValueOperator,
  SeveralValueOperator,
  TwoValueOperator
} from "./Condition.ts"
import type { ConditionOperator, Join } from "./Condition.ts"
import type { PropertyDescription } from "./Metadata.ts"
import type { FilterInput } from "./Offers.ts"
import { sortable } from "./Order.rules.ts"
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

const between = (property: PropertyApiName, from: ScalarValue, to: ScalarValue): ObjectFilter =>
  Filter.every([Filter.gte(property, from), Filter.lte(property, to)])

const oneValue: {
  readonly [K in OneValueOperator]: (property: PropertyApiName, value: ScalarValue) => ObjectFilter
} = {
  Contains: Filter.containsText,
  StartsWith: Filter.startsWith,
  EndsWith: Filter.endsWith,
  AtLeast: Filter.gte,
  AtMost: Filter.lte,
  OnOrAfter: Filter.gte,
  OnOrBefore: Filter.lte,
  Is: Filter.eq,
  Has: Filter.contains
}

/**
 * The port's filter a condition writes: "contains" a `ContainsText` leaf, "is any of" an `In`, "is none of" a `Not`
 * of an `In`, "is between" an `And` of `Gte` and `Lte`, "is set" an `IsNull(false)`. A condition holds exactly the
 * values its operator takes, so every one writes a filter.
 *
 * @category converting
 */
export const toFilter: (condition: Condition) => ObjectFilter = Condition.match({
  None: ({ property, operator }) =>
    NoValueOperator.match(operator, {
      IsNotSet: () => Filter.isNull(property),
      IsSet: () => Filter.isNotNull(property)
    }),
  One: ({ property, operator, value }) => oneValue[operator](property, value),
  Two: ({ property, from, to }) => between(property, from, to),
  Several: ({ property, operator, values }) =>
    SeveralValueOperator.match(operator, {
      IsAnyOf: () => Filter.oneOf(property, values),
      IsNoneOf: () => Filter.not(Filter.oneOf(property, values))
    })
})

const isDay = (properties: PropertyTable, property: PropertyApiName): boolean =>
  pipe(
    R.get(properties, property),
    O.exists((definition) => PropertyType.isAnyOf(["Date", "Timestamp"])(operandType(definition.dataType)))
  )

const byName = (filter: Filter.PropertyFilter): O.Option<PropertyApiName> =>
  PropertySelector.matchOrElse(filter.property, { Property: ({ apiName }) => O.some(apiName) }, () => O.none())

const one = (filter: Filter.PropertyFilter, operator: OneValueOperator, value: ScalarValue): O.Option<Condition> =>
  O.map(byName(filter), (property) => Condition.cases.One.make({ property, operator, value }))

const several = (
  filter: Filter.PropertyFilter,
  operator: SeveralValueOperator,
  values: ReadonlyArray<ScalarValue>
): O.Option<Condition> =>
  A.isReadonlyArrayNonEmpty(values)
    ? O.map(byName(filter), (property) => Condition.cases.Several.make({ property, operator, values }))
    : O.none()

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
      ContainsText: (found) => one(found, "Contains", found.value),
      StartsWith: (found) => one(found, "StartsWith", found.value),
      EndsWith: (found) => one(found, "EndsWith", found.value),
      In: (found) => several(found, "IsAnyOf", found.value),
      Gte: (found) => one(found, day(found) ? "OnOrAfter" : "AtLeast", found.value),
      Lte: (found) => one(found, day(found) ? "OnOrBefore" : "AtMost", found.value),
      Eq: (found) => one(found, "Is", found.value),
      Contains: (found) => one(found, "Has", found.value),
      IsNull: (found) =>
        O.map(byName(found), (property) =>
          Condition.cases.None.make({ property, operator: found.value ? "IsNotSet" : "IsSet" })
        ),
      Not: ({ filter: inner }) => (isIn(inner) ? several(inner, "IsNoneOf", inner.value) : O.none()),
      And: ({ filters }) =>
        pipe(
          O.zipWith(A.get(filters, 0), A.get(filters, 1), (low, high) => ({ low, high })),
          O.filter(() => filters.length === 2),
          O.flatMap(({ low, high }) =>
            isGte(low) && isLte(high)
              ? pipe(
                  O.zipWith(byName(low), byName(high), (from, to) => ({ from, to })),
                  O.filter(({ from, to }) => from === to),
                  O.map(({ from: property }) =>
                    Condition.cases.Two.make({
                      property,
                      operator: isDay(properties, property) ? "DateBetween" : "Between",
                      from: low.value,
                      to: high.value
                    })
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
// PROVISIONAL R29 (asked of Benjamin): the text conditions are not offered on a property that lists its values (a
// code such as the category). The text leaves compare the stored code ("RawMaterials"), while the cell, the chip and
// the search say the owner's words ("raw-materials"), so "contains raw-materials" would find nothing; the facet's
// ticks in the owner's words cover such a column. The other answer, a text leaf compiled against the words (each code
// whose words match becoming an `In` of codes), changes this line and the interpreter's text leaves.
const offersText = (definition: PropertyDefinition): boolean => O.isNone(definition.options)

const offered: { readonly [I in FilterInput]: (definition: PropertyDefinition) => ReadonlyArray<ConditionOperator> } =
  {
    Text: (definition) => (offersText(definition) ? ["Contains", "StartsWith", "EndsWith"] : []),
    Facet: (definition) => (O.isSome(definition.options) ? ["IsAnyOf", "IsNoneOf"] : []),
    Range: () => ["Between", "AtLeast", "AtMost"],
    DateRange: () => ["OnOrAfter", "OnOrBefore", "DateBetween"],
    Toggle: () => ["Is"],
    Contains: () => ["Has"],
    Blank: (definition) =>
      definition.presence !== "Required" || PropertyType.guards.Array(definition.dataType)
        ? ["IsNotSet", "IsSet"]
        : []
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

// The data types whose operand is written as the text typed: their digits or their day are kept exactly.
const isKeptAsText = S.is(PropertyTypeKind.pick(["Decimal", "Long", "Date", "Timestamp", "String"]))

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
        isKeptAsText(tag)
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
 * popup can say "Type a whole number", and which of the values it is), no value chosen of a list, one end of a range
 * left empty, or a range whose start is after its end (never swapped silently: the person's values are theirs).
 *
 * @category models
 */
export type DraftProblem = Data.TaggedEnum<{
  Unreadable: { readonly kind: PropertyTypeKind; readonly index: number }
  NoneChosen: {}
  OneEnd: {}
  Reversed: {}
}>

/**
 * Constructors and matchers of {@link DraftProblem}.
 *
 * @category constructors
 */
export const DraftProblem = Data.taggedEnum<DraftProblem>()

const isNoValue = S.is(NoValueOperator)
const isOneValue = S.is(OneValueOperator)
const isTwoValue = S.is(TwoValueOperator)

const isBlankText = (text: string): boolean => Str.isEmpty(Str.trim(text))

// Whether a range's two read ends are in order (a start equal to its end is one value). A range is offered only on
// numbers and days, which no language orders differently, so no locale is asked for. Ends the codec cannot read are
// left to the interpreter, which refuses them.
const inOrder = (column: { readonly property: PropertyDescription }, from: ScalarValue, to: ScalarValue): boolean => {
  const type = column.property.definition.dataType
  const decode = S.decodeUnknownResult(operandCodec(type))
  return O.match(sortable(operandType(type), "und"), {
    onNone: () => true,
    onSome: (scalar) =>
      Result.match(Result.all([decode(from), decode(to)]), {
        onFailure: () => true,
        onSuccess: ([start, end]) => scalar.order(start, end) <= 0
      })
  })
}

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
    const property = PropertyApiName.make(column.property.name)
    // The value typed at a place, read as the column's data type; a missing one is empty text, which no column reads.
    const at = (index: number) =>
      Result.mapError(operandOf(column, O.getOrElse(A.get(typed, index), () => "")), (kind) =>
        DraftProblem.Unreadable({ kind, index })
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
