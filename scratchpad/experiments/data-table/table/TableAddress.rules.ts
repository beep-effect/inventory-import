/**
 * A table's query and view in the page's address, and back: today's compact keys (`sort=sku.asc,name.desc`,
 * `joinOperator=or`, `search=steel`, one key a filtered column, `category=in.Supplies,Packaging`), with no page key,
 * under the table's prefix, and the view's `hide` (or `show`), `pin`, `format`, `total` and `coverage` where they
 * differ from the view the table opened with. A tree the compact keys cannot write back exactly goes whole in `where`, as base64url JSON. A bad key is refused with
 * its reason and read as if it were absent.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Equivalence from "effect/Equivalence"
import { dual, identity, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Base64Url from "effect/encoding/Base64Url"

import type { ConditionOperator } from "@beep/table-schema/Condition"
import {
  Condition,
  Join,
  NoValueOperator,
  OneValueOperator,
  SeveralValueOperator,
  TwoValueOperator
} from "@beep/table-schema/Condition"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import type { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import { PropertySelector, PropertyType } from "@beep/table-schema/Property"
import { RelativeRange, WithinRange } from "@beep/table-schema/RelativeRange"
import type { AddressEntry } from "@beep/table-schema/TableAddress"
import { QueryKey, ViewKey } from "@beep/table-schema/TableAddress"
import { TableQuery } from "@beep/table-schema/TableQuery"
import { ColumnPin, ColumnView, ColumnWidth, TableView } from "@beep/table-schema/TableView"
import type { Calculation } from "@beep/table-schema/Totals"
import type { ScalarValue } from "@beep/table-schema/Value"
import { getSomesStruct } from "@beep/utils/Option"

import type { PropertyDescription } from "./Metadata.ts"
import { conditionOfDraft, fromFilter, operandOf, toFilter } from "./QueryEdit.rules.ts"
import { groupByPin } from "./TableView.rules.ts"

type ObjectFilter = FilterModel.ObjectFilter

/**
 * What the query's keys need of a table: its prefix (empty for none) and its columns, by which a key's text is read as
 * the column's own value.
 *
 * @category models
 */
export interface QueryAddressOptions {
  readonly prefix: string
  readonly columns: ReadonlyArray<{ readonly property: PropertyDescription; readonly sortable: boolean }>
}

/**
 * A column's format choices, by id: what an address's `format` is read against.
 *
 * @category models
 */
export interface ColumnFormats {
  readonly property: string
  readonly choices: ReadonlyArray<FormatChoiceId>
}

/**
 * A column's calculations in the totals row: what an address's `total` is read against.
 *
 * @category models
 */
export interface ColumnCalculations {
  readonly property: string
  readonly calculations: ReadonlyArray<Calculation>
}

/**
 * What the view's keys need: the prefix, the view the table opens with (the keys say only how this one differs), each
 * column's format choices (none given: no column offers one, and a `format` key is refused), each column's
 * calculations (none given: a `total` key is refused) and the columns the rows may be grouped by (none given: a
 * `group` key is refused).
 *
 * @category models
 */
export interface ViewAddressOptions {
  readonly prefix: string
  readonly base: TableView
  readonly formats?: ReadonlyArray<ColumnFormats>
  readonly totals?: ReadonlyArray<ColumnCalculations>
  readonly groupable?: ReadonlyArray<string>
}

/**
 * A read of the address: what it says, and each key refused with why.
 *
 * @category models
 */
export interface AddressRead<A> {
  readonly value: A
  readonly refused: ReadonlyArray<string>
}

// -----------------------------------------------------------------------------
// Keys
// -----------------------------------------------------------------------------

const keyOf: {
  (key: string): (prefix: string) => string
  (prefix: string, key: string): string
} = dual(2, (prefix: string, key: string): string => (Str.isEmpty(prefix) ? key : `${prefix}.${key}`))

// A key the address holds more than once is one setting said twice: the first is read, each later one refused by name,
// so no value of the address is dropped without a word. Decided (a key a link says twice reads the first).
const secondKeys: {
  (prefix: string, keys: ReadonlyArray<string>): (entries: ReadonlyArray<AddressEntry>) => ReadonlyArray<string>
  (entries: ReadonlyArray<AddressEntry>, prefix: string, keys: ReadonlyArray<string>): ReadonlyArray<string>
} = dual(
  3,
  (entries: ReadonlyArray<AddressEntry>, prefix: string, keys: ReadonlyArray<string>): ReadonlyArray<string> =>
    A.flatMap(keys, (key) =>
      A.map(
        A.drop(
          A.filter(entries, ([found]) => found === keyOf(prefix, key)),
          1
        ),
        ([, text]) => `${key}: "${text}" is a second ${key} key`
      )
    )
)

/** The query's own keys, as today's names them (`page` and `perPage` are gone with the page footer). */
const queryKeys = QueryKey.literals
/** The view's keys. */
const viewKeys = ViewKey.literals

/**
 * Whether an address key is one the table's query writes: its sort, join, search, `where`, or a column's key.
 *
 * @category rules
 */
export const ownsQueryKey: {
  (options: QueryAddressOptions): (key: string) => boolean
  (key: string, options: QueryAddressOptions): boolean
} = dual(
  2,
  (key: string, options: QueryAddressOptions): boolean =>
    A.some(queryKeys, (own) => keyOf(options.prefix, own) === key) ||
    A.some(options.columns, (column) => keyOf(options.prefix, column.property.name) === key)
)

/**
 * Whether an address key is one the table's view writes.
 *
 * @category rules
 */
export const ownsViewKey: {
  (prefix: string): (key: string) => boolean
  (key: string, prefix: string): boolean
} = dual(2, (key: string, prefix: string): boolean => A.some(viewKeys, (own) => keyOf(prefix, own) === key))

/**
 * The address with the keys `owns` names replaced by `written`, every other key kept in its place.
 *
 * @category rules
 */
export const replaceOwned: {
  (
    owns: (key: string) => boolean,
    written: ReadonlyArray<AddressEntry>
  ): (current: ReadonlyArray<AddressEntry>) => ReadonlyArray<AddressEntry>
  (
    current: ReadonlyArray<AddressEntry>,
    owns: (key: string) => boolean,
    written: ReadonlyArray<AddressEntry>
  ): ReadonlyArray<AddressEntry>
} = dual(
  3,
  (
    current: ReadonlyArray<AddressEntry>,
    owns: (key: string) => boolean,
    written: ReadonlyArray<AddressEntry>
  ): ReadonlyArray<AddressEntry> =>
    A.appendAll(
      A.filter(current, ([key]) => !owns(key)),
      written
    )
)

// -----------------------------------------------------------------------------
// A list's text, as today's (`joinListValue`, `parseListValue`)
// -----------------------------------------------------------------------------

const isTrimmed = S.is(S.Trimmed)
const decodeBareItem = S.decodeResult(S.Trim)

const needsQuotes = (value: string): boolean =>
  Str.includes(",")(value) || Str.includes('"')(value) || !isTrimmed(value)

const listText = (values: ReadonlyArray<string>): string =>
  A.join(
    A.map(values, (value) => (needsQuotes(value) ? `"${pipe(value, Str.replaceAll('"', '""'))}"` : value)),
    ","
  )

interface ListRead {
  readonly items: Chunk.Chunk<string>
  readonly item: string
  readonly quoted: boolean
  readonly wasQuoted: boolean
  readonly skip: boolean
}

const listStart: ListRead = { items: Chunk.empty(), item: "", quoted: false, wasQuoted: false, skip: false }

// The list with its finished item added: a quoted item as written, a bare one trimmed.
const withItem = ({ items, item, wasQuoted }: ListRead): Chunk.Chunk<string> =>
  wasQuoted
    ? Chunk.append(items, item)
    : Result.match(decodeBareItem(item), {
        onSuccess: (bare) => Chunk.append(items, bare),
        onFailure: () => Chunk.append(items, item)
      })

const readList = (text: string): ReadonlyArray<string> => {
  const units = Str.split(text, "")
  const end = A.reduce(units, listStart, (at: ListRead, unit, index): ListRead =>
    at.skip
      ? { ...at, skip: false }
      : unit === '"'
        ? at.quoted && units[index + 1] === '"'
          ? { ...at, item: `${at.item}"`, skip: true }
          : { ...at, quoted: !at.quoted, wasQuoted: true }
        : unit === "," && !at.quoted
          ? {
              ...at,
              items: withItem(at),
              item: "",
              wasQuoted: false
            }
          : { ...at, item: `${at.item}${unit}` }
  )
  return Str.isEmpty(text) ? [] : Chunk.toReadonlyArray(withItem(end))
}

// -----------------------------------------------------------------------------
// A condition's text
// -----------------------------------------------------------------------------

/**
 * Each comparison's name in the address: today's (`data-table-utils.ts` `FILTER_OPERATORS`), then the additions'.
 *
 * @category data
 */
export const operatorNames: { readonly [K in ConditionOperator]: string } = {
  Is: "eq",
  IsNot: "neq",
  Contains: "ilike",
  DoesNotContain: "not.ilike",
  Lt: "lt",
  Lte: "lte",
  Gt: "gt",
  Gte: "gte",
  Between: "between",
  IsAnyOf: "in",
  IsNoneOf: "not.in",
  IsNotSet: "is.empty",
  IsSet: "not.is.empty",
  StartsWith: "starts",
  EndsWith: "ends",
  HasAnyOf: "has",
  HasAllOf: "has.all",
  HasNoneOf: "not.has"
}

// The longest name first, so "not.ilike" is not read as "not.in" or "has.all" as "has".
const allNamesLongestFirst: ReadonlyArray<readonly [ConditionOperator, string]> = A.sort(
  A.map(
    A.appendAll(
      A.appendAll(NoValueOperator.literals, OneValueOperator.literals),
      A.appendAll(TwoValueOperator.literals, SeveralValueOperator.literals)
    ),
    (operator: ConditionOperator) => [operator, operatorNames[operator]] as const
  ),
  Order.mapInput(Order.flip(Order.Number), ([, name]: readonly [ConditionOperator, string]) => name.length)
)

const scalarText = (value: ScalarValue): string => (P.isString(value) ? value : String(value))

// A data type's name with its article, as the refusal says it: "an Integer", "an Array", "a Decimal".
const aKind = (kind: PropertyTypeKind): string => (/^[AEIOU]/.test(kind) ? `an ${kind}` : `a ${kind}`)

const conditionText = (condition: Condition): string =>
  Condition.match(condition, {
    None: ({ operator }) => operatorNames[operator],
    One: ({ operator, value }) => `${operatorNames[operator]}.${scalarText(value)}`,
    Two: ({ operator, from, to }) => `${operatorNames[operator]}.${listText([scalarText(from), scalarText(to)])}`,
    Several: ({ operator, values }) => `${operatorNames[operator]}.${listText(A.map(values, scalarText))}`
  })

const isNoValue = S.is(NoValueOperator)
const isOneValue = S.is(OneValueOperator)
const isTwoValue = S.is(TwoValueOperator)
const isSeveralValue = S.is(SeveralValueOperator)

// What reading one condition's values needs: its column, the property it names, the comparison's name in the address
// and the reader of one value.
interface ConditionReading {
  readonly column: { readonly property: PropertyDescription }
  readonly property: PropertyApiName
  readonly name: string
  readonly read: (typed: string) => Result.Result<ScalarValue, string>
}

// A value read as the column's data type, and one of its codes where the property lists them.
const valueReader =
  (column: { readonly property: PropertyDescription }) =>
  (typed: string): Result.Result<ScalarValue, string> =>
    operandOf(column, typed).pipe(
      Result.mapError((kind) => `${column.property.name}: "${typed}" is not ${aKind(kind)}`),
      Result.flatMap((value) =>
        O.match(column.property.definition.options, {
          onNone: () => Result.succeed(value),
          onSome: (listed) =>
            A.contains(listed, value)
              ? Result.succeed(value)
              : Result.fail(`${column.property.name}: "${typed}" is not one of its values`)
        })
      )
    )

// A comparison that takes no value, refused when the address gives it one.
const noValueCondition: {
  (operator: NoValueOperator, rest: O.Option<string>): (reading: ConditionReading) => Result.Result<Condition, string>
  (reading: ConditionReading, operator: NoValueOperator, rest: O.Option<string>): Result.Result<Condition, string>
} = dual(
  3,
  (reading: ConditionReading, operator: NoValueOperator, rest: O.Option<string>): Result.Result<Condition, string> =>
    O.isNone(rest)
      ? Result.succeed(Condition.cases.None.make({ property: reading.property, operator }))
      : Result.fail(`${reading.column.property.name}: "${reading.name}" takes no value`)
)

// A comparison of two values (a range), in the order the reader supplied them.
const twoValueCondition: {
  (
    operator: TwoValueOperator,
    items: ReadonlyArray<string>
  ): (reading: ConditionReading) => Result.Result<Condition, string>
  (
    reading: ConditionReading,
    operator: TwoValueOperator,
    items: ReadonlyArray<string>
  ): Result.Result<Condition, string>
} = dual(
  3,
  (
    reading: ConditionReading,
    operator: TwoValueOperator,
    items: ReadonlyArray<string>
  ): Result.Result<Condition, string> => {
    const { column, name, property, read } = reading
    const ends = items.length === 2 ? O.all([A.head(items), A.get(items, 1)]) : O.none()
    return O.match(ends, {
      onNone: () => Result.fail(`${column.property.name}: "${name}" needs two values`),
      onSome: ([first, last]) =>
        Result.flatMap(Result.all([read(first), read(last)]), ([from, to]) =>
          // A range keeps the order the reader supplied.
          Result.match(conditionOfDraft(column, operator, [first, last]), {
            onSuccess: () => Result.succeed(Condition.cases.Two.make({ property, operator, from, to })),
            onFailure: () => Result.fail(`${column.property.name}: "${first}" is after "${last}"`)
          })
        )
    })
  }
)

// A comparison of several values: the first value that does not read refuses it, and it needs one at least.
const severalValueCondition: {
  (
    operator: SeveralValueOperator,
    items: ReadonlyArray<string>
  ): (reading: ConditionReading) => Result.Result<Condition, string>
  (
    reading: ConditionReading,
    operator: SeveralValueOperator,
    items: ReadonlyArray<string>
  ): Result.Result<Condition, string>
} = dual(
  3,
  (
    reading: ConditionReading,
    operator: SeveralValueOperator,
    items: ReadonlyArray<string>
  ): Result.Result<Condition, string> => {
    const values = A.map(items, reading.read)
    const failed = A.getFailures(values)
    const chosen = A.getSuccesses(values)
    return A.isReadonlyArrayNonEmpty(failed)
      ? Result.fail(A.headNonEmpty(failed))
      : A.isReadonlyArrayNonEmpty(chosen)
        ? Result.succeed(Condition.cases.Several.make({ property: reading.property, operator, values: chosen }))
        : Result.fail(`${reading.column.property.name}: "${reading.name}" needs a value`)
  }
)

// A comparison that takes values, read from the text after its name.
const valuedCondition: {
  (operator: ConditionOperator, text: string): (reading: ConditionReading) => Result.Result<Condition, string>
  (reading: ConditionReading, operator: ConditionOperator, text: string): Result.Result<Condition, string>
} = dual(
  3,
  (reading: ConditionReading, operator: ConditionOperator, text: string): Result.Result<Condition, string> => {
    if (isOneValue(operator))
      return Result.map(reading.read(text), (value) =>
        Condition.cases.One.make({ property: reading.property, operator, value })
      )
    if (isTwoValue(operator)) return twoValueCondition(reading, operator, readList(text))
    if (isSeveralValue(operator)) return severalValueCondition(reading, operator, readList(text))
    return Result.fail(`${reading.column.property.name}: "${reading.name}" names no comparison`)
  }
)

// A condition whose comparison was found by its name: the text after the name, when there is any, holds its values.
const namedCondition: {
  (
    text: string,
    found: readonly [ConditionOperator, string]
  ): (column: { readonly property: PropertyDescription }) => Result.Result<Condition, string>
  (
    column: { readonly property: PropertyDescription },
    text: string,
    found: readonly [ConditionOperator, string]
  ): Result.Result<Condition, string>
} = dual(
  3,
  (
    column: { readonly property: PropertyDescription },
    text: string,
    [operator, name]: readonly [ConditionOperator, string]
  ): Result.Result<Condition, string> => {
    const reading: ConditionReading = {
      column,
      property: PropertyApiName.make(column.property.name),
      name,
      read: valueReader(column)
    }
    const rest = text === name ? O.none<string>() : O.some(Str.slice(name.length + 1)(text))
    if (isNoValue(operator)) return noValueCondition(reading, operator, rest)
    return O.match(rest, {
      onNone: () => Result.fail(`${column.property.name}: "${name}" needs a value`),
      onSome: (after) => valuedCondition(reading, operator, after)
    })
  }
)

// A column's key text read back as a condition, or why not.
const conditionOfText: {
  (text: string): (column: { readonly property: PropertyDescription }) => Result.Result<Condition, string>
  (column: { readonly property: PropertyDescription }, text: string): Result.Result<Condition, string>
} = dual(2, (column: { readonly property: PropertyDescription }, text: string): Result.Result<Condition, string> =>
  O.match(
    A.findFirst(allNamesLongestFirst, ([, name]) => text === name || Str.startsWith(`${name}.`)(text)),
    {
      onNone: () => Result.fail(`${column.property.name}: "${text}" names no comparison`),
      onSome: (found) => namedCondition(column, text, found)
    }
  )
)

// -----------------------------------------------------------------------------
// The tree whole, as base64url JSON
// -----------------------------------------------------------------------------

const FilterJson = S.fromJsonString(FilterModel.ObjectFilter)
const encodeFilterJson = S.encodeResult(FilterJson)
const decodeFilterJson = S.decodeUnknownResult(FilterJson)

const filterText = (filter: ObjectFilter): O.Option<string> =>
  encodeFilterJson(filter).pipe(
    Result.getSuccess,
    O.map((json) => Base64Url.encode(json))
  )

// The longest `where` read: today's keys are short, and a longer one is refused before it is decoded, so no nesting
// can run the decoder out of stack.
const maxWhere = 4000

const filterOfText = (text: string): Result.Result<ObjectFilter, string> =>
  text.length > maxWhere
    ? Result.fail(`where: longer than ${maxWhere} characters`)
    : pipe(
        Base64Url.decodeString(text),
        Result.mapError(() => "where: not base64url"),
        Result.flatMap((json) =>
          // A defect of the decoder (a nesting too deep for it) is a refusal like any other, never a throw.
          Result.flatMap(
            Result.try({
              try: () => Result.mapError(decodeFilterJson(json), () => "where: not a filter"),
              catch: () => "where: not a filter"
            }),
            identity
          )
        )
      )

const sameEncodedText = O.makeEquivalence(Equivalence.String)

const sameFilter: {
  (b: O.Option<ObjectFilter>): (a: O.Option<ObjectFilter>) => boolean
  (a: O.Option<ObjectFilter>, b: O.Option<ObjectFilter>): boolean
} = dual(2, (a: O.Option<ObjectFilter>, b: O.Option<ObjectFilter>): boolean =>
  O.isNone(a) || O.isNone(b) ? O.isNone(a) && O.isNone(b) : sameEncodedText(filterText(a.value), filterText(b.value))
)

// -----------------------------------------------------------------------------
// The sort
// -----------------------------------------------------------------------------

const OrderingJson = PropertyOrdering.pipe(S.Array, S.fromJsonString)
const encodeOrderingJson = S.encodeResult(OrderingJson)
const decodeOrderingJson = S.decodeUnknownResult(OrderingJson)

const sortText = (orderBy: ReadonlyArray<PropertyOrdering>): string =>
  A.join(
    A.map(orderBy, (key) =>
      O.match(key.direction, {
        onNone: () => key.property,
        onSome: (direction) => `${key.property}.${direction === "Desc" ? "desc" : "asc"}`
      })
    ),
    ","
  )

interface AddressField {
  readonly name: string
  readonly suffix: O.Option<string>
}

const splitAddressField: {
  (separator: (text: string) => O.Option<number>): (text: string) => AddressField
  (text: string, separator: (text: string) => O.Option<number>): AddressField
} = dual(2, (text: string, separator: (text: string) => O.Option<number>): AddressField =>
  separator(text).pipe(
    O.filter((at) => at > 0),
    O.match({
      onNone: () => ({ name: text, suffix: O.none() }),
      onSome: (at) => ({ name: Str.slice(text, 0, at), suffix: O.some(Str.slice(text, at + 1)) })
    })
  )
)

const orderingOfText = (text: string): Result.Result<ReadonlyArray<PropertyOrdering>, string> =>
  Str.startsWith("[")(text)
    ? Result.mapError(decodeOrderingJson(text), () => "sort: not a list of sort keys")
    : Result.all(
        A.map(Str.split(text, ","), (part): Result.Result<PropertyOrdering, string> => {
          const { name, suffix } = splitAddressField(part, Str.lastIndexOf("."))
          const direction = O.flatMap(suffix, (text) =>
            text === "asc" ? O.some("Asc" as const) : text === "desc" ? O.some("Desc" as const) : O.none()
          )
          const property = O.isSome(direction) ? name : part
          return Str.isEmpty(property)
            ? Result.fail("sort: a key names no column")
            : Result.succeed(PropertyOrdering.make({ property: PropertyApiName.make(property), direction }))
        })
      )

const sameOrdering: {
  (b: ReadonlyArray<PropertyOrdering>): (a: ReadonlyArray<PropertyOrdering>) => boolean
  (a: ReadonlyArray<PropertyOrdering>, b: ReadonlyArray<PropertyOrdering>): boolean
} = dual(2, (a: ReadonlyArray<PropertyOrdering>, b: ReadonlyArray<PropertyOrdering>): boolean =>
  sameEncodedText(encodeOrderingJson(a).pipe(Result.getSuccess), encodeOrderingJson(b).pipe(Result.getSuccess))
)

// -----------------------------------------------------------------------------
// The query
// -----------------------------------------------------------------------------

const isAnd = FilterModel.ObjectFilter.guards.And
const isOr = FilterModel.ObjectFilter.guards.Or

// The query's keys as compact text, or none when a part of the tree is not a condition of one column.
const compactWhere: {
  (options: QueryAddressOptions): (where: ObjectFilter) => O.Option<ReadonlyArray<AddressEntry>>
  (where: ObjectFilter, options: QueryAddressOptions): O.Option<ReadonlyArray<AddressEntry>>
} = dual(2, (where: ObjectFilter, options: QueryAddressOptions): O.Option<ReadonlyArray<AddressEntry>> => {
  if (!isAnd(where) && !isOr(where)) {
    return O.none()
  }
  const entries = A.map(where.filters, (chip) =>
    O.flatMap(fromFilter(chip, {}), (condition) =>
      A.some(options.columns, (column) => column.property.name === condition.property)
        ? O.some([keyOf(options.prefix, condition.property), conditionText(condition)] as const)
        : O.none()
    )
  )
  return A.every(entries, O.isSome)
    ? O.some(
        A.appendAll(A.getSomes(entries), isOr(where) ? [[keyOf(options.prefix, "joinOperator"), "or"] as const] : [])
      )
    : O.none()
})

// The columns kept within a relative range, as "firstReceivedOn.Last30Days", in a list: the range, never its days.
const withinEntries: {
  (options: QueryAddressOptions): (query: TableQuery) => ReadonlyArray<AddressEntry>
  (query: TableQuery, options: QueryAddressOptions): ReadonlyArray<AddressEntry>
} = dual(2, (query: TableQuery, options: QueryAddressOptions): ReadonlyArray<AddressEntry> =>
  A.isReadonlyArrayEmpty(query.within)
    ? []
    : [
        [
          keyOf(options.prefix, "within"),
          listText(A.map(query.within, (within) => `${within.property}.${within.range}`))
        ]
      ]
)

const isRange = S.is(RelativeRange)

// One "column.Range" of the address's `within`: a column of days or instants of this table, and a range it knows.
const withinOfText: {
  (options: QueryAddressOptions): (text: string) => Result.Result<WithinRange, string>
  (text: string, options: QueryAddressOptions): Result.Result<WithinRange, string>
} = dual(2, (text: string, options: QueryAddressOptions): Result.Result<WithinRange, string> => {
  const read = ([property, range]: readonly [string, string]): Result.Result<WithinRange, string> =>
    O.match(
      A.findFirst(options.columns, (column) => column.property.name === property),
      {
        onNone: () => Result.fail(`within: "${property}" is not a column of this table`),
        onSome: (column) =>
          !PropertyType.guards.Date(column.property.definition.dataType) &&
          !PropertyType.guards.Timestamp(column.property.definition.dataType)
            ? Result.fail(`within: ${property} holds no days`)
            : isRange(range)
              ? Result.succeed(WithinRange.make({ property: PropertyApiName.make(property), range }))
              : Result.fail(`within: "${range}" is not a range of days`)
      }
    )
  return O.match(Str.lastIndexOf(".")(text), {
    onNone: () => read([text, ""]),
    onSome: (at) => read([Str.slice(text, 0, at), Str.slice(text, at + 1)])
  })
})

const writeCompact: {
  (options: QueryAddressOptions, compactSort: boolean): (query: TableQuery) => ReadonlyArray<AddressEntry>
  (query: TableQuery, options: QueryAddressOptions, compactSort: boolean): ReadonlyArray<AddressEntry>
} = dual(3, (query: TableQuery, options: QueryAddressOptions, compactSort: boolean): ReadonlyArray<AddressEntry> => {
  const sortEntry = (text: string): ReadonlyArray<AddressEntry> => [[keyOf(options.prefix, "sort"), text]]
  const sort: ReadonlyArray<AddressEntry> = A.isReadonlyArrayEmpty(query.orderBy)
    ? []
    : compactSort
      ? sortEntry(sortText(query.orderBy))
      : Result.match(encodeOrderingJson(query.orderBy), { onSuccess: sortEntry, onFailure: () => sortEntry("[]") })
  const search: ReadonlyArray<AddressEntry> = Str.isEmpty(query.search)
    ? []
    : [[keyOf(options.prefix, "search"), query.search]]
  const prefix = A.appendAll(sort, search)
  return O.match(query.where, {
    onNone: () => prefix,
    onSome: (tree) =>
      O.match(compactWhere(tree, options), {
        onNone: () =>
          O.match(filterText(tree), {
            onNone: () => prefix,
            onSome: (text) => A.append(prefix, [keyOf(options.prefix, "where"), text] as const)
          }),
        onSome: (entries) => A.appendAll(prefix, entries)
      })
  })
})

const writeWhole: {
  (options: QueryAddressOptions): (query: TableQuery) => ReadonlyArray<AddressEntry>
  (query: TableQuery, options: QueryAddressOptions): ReadonlyArray<AddressEntry>
} = dual(2, (query: TableQuery, options: QueryAddressOptions): ReadonlyArray<AddressEntry> =>
  A.appendAll(
    A.filter(
      writeCompact(query, options, false),
      ([key]) => key === keyOf(options.prefix, "sort") || key === keyOf(options.prefix, "search")
    ),
    O.match(query.where, {
      onNone: () => [],
      onSome: (tree) =>
        O.match(filterText(tree), { onNone: () => [], onSome: (text) => [[keyOf(options.prefix, "where"), text]] })
    })
  )
)

// The text the address holds under a key of this table, read with the table's prefix.
const textAt =
  (address: { readonly entries: ReadonlyArray<AddressEntry>; readonly prefix: string }) =>
  (key: string): O.Option<string> =>
    O.map(
      A.findFirst(address.entries, ([found]) => found === keyOf(address.prefix, key)),
      ([, text]) => text
    )

/**
 * Reads a table's query from the address: its sort, its search, and either the conditions of its column keys joined
 * by `joinOperator` (and when not said) in the order the address holds them, or the whole tree from `where`; and the
 * columns kept within a relative range from `within` ("firstReceivedOn.Last30Days"). Each key that cannot be read is
 * refused with why and read as absent; a key said twice is read once, the second refused.
 *
 * @category rules
 */
export const readQuery: {
  (options: QueryAddressOptions): (entries: ReadonlyArray<AddressEntry>) => AddressRead<TableQuery>
  (entries: ReadonlyArray<AddressEntry>, options: QueryAddressOptions): AddressRead<TableQuery>
} = dual(2, (entries: ReadonlyArray<AddressEntry>, options: QueryAddressOptions): AddressRead<TableQuery> => {
  const at = textAt({ entries, prefix: options.prefix })
  const named = (property: string) => A.findFirst(options.columns, (column) => column.property.name === property)
  // Each sort key on a column of this table that can be sorted; else the sort is refused, with the first key why.
  const sort = O.map(at("sort"), (text) =>
    Result.flatMap(orderingOfText(text), (keys) =>
      O.match(
        A.findFirst(keys, (key) =>
          O.match(named(key.property), {
            onNone: () => O.some(`sort: "${key.property}" is not a column of this table`),
            onSome: (column) => (column.sortable ? O.none() : O.some(`sort: ${key.property} cannot be sorted`))
          })
        ),
        { onNone: () => Result.succeed(keys), onSome: (why) => Result.fail(why) }
      )
    )
  )
  const search = O.map(at("search"), (text): Result.Result<string, string> =>
    text.length <= 200 ? Result.succeed(text) : Result.fail("search: longer than 200 characters")
  )
  const join = O.map(at("joinOperator"), (text): Result.Result<Join, string> =>
    text === "or"
      ? Result.succeed("Or")
      : text === "and"
        ? Result.succeed("And")
        : Result.fail(`joinOperator: "${text}"`)
  )
  const chips = A.filterMap(entries, ([key, text]) =>
    O.match(
      A.findFirst(options.columns, (column) => keyOf(options.prefix, column.property.name) === key),
      {
        onNone: () => Result.failVoid,
        onSome: (column) => conditionOfText(column, text).pipe(Result.map(toFilter), Result.succeed)
      }
    )
  )
  // The whole tree, every property it names a column of this table.
  const whole = O.map(at("where"), (text) =>
    Result.flatMap(filterOfText(text), (tree) =>
      O.match(
        A.findFirst(FilterBehavior.selectorsOf(tree), (selector) =>
          PropertySelector.matchOrElse(
            selector,
            {
              Property: ({ apiName }) =>
                O.isNone(named(apiName)) ? O.some(`where: "${apiName}" is not a column of this table`) : O.none(),
              StructField: ({ propertyApiName }) =>
                O.isNone(named(propertyApiName))
                  ? O.some(`where: "${propertyApiName}" is not a column of this table`)
                  : O.none()
            },
            () => O.none<string>()
          )
        ),
        { onNone: () => Result.succeed(tree), onSome: (why) => Result.fail(why) }
      )
    )
  )
  // Each range read on its own: one the table cannot read is refused by name, the others kept; a column named twice
  // keeps its first range.
  const within = O.match(at("within"), {
    onNone: (): ReadonlyArray<Result.Result<WithinRange, string>> => [],
    onSome: (text) => A.map(readList(text), (item) => withinOfText(item, options))
  })
  const ranges = A.dedupeWith(A.getSuccesses(within), (a, b) => a.property === b.property)
  const joined = O.flatMap(join, Result.getSuccess)
  const fromWhole = O.flatMap(whole, Result.getSuccess)
  const read = A.getSuccesses(chips)
  const where: O.Option<ObjectFilter> = O.match(fromWhole, {
    onSome: O.some,
    onNone: () =>
      A.isReadonlyArrayEmpty(read)
        ? O.none()
        : O.some(O.contains(joined, Join.Enum.Or) ? FilterBehavior.some(read) : FilterBehavior.every(read))
  })
  // The whole tree and a column's key both said: the tree is read, each column key refused by name.
  const besideWhole = O.isSome(fromWhole)
    ? A.filterMap(entries, ([key]) =>
        A.some(options.columns, (column) => keyOf(options.prefix, column.property.name) === key)
          ? Result.succeed(`${key}: left out, the address holds the whole filter in where`)
          : Result.failVoid
      )
    : []
  const failure = <A>(found: O.Option<Result.Result<A, string>>): ReadonlyArray<string> =>
    found.pipe(O.flatMap(Result.getFailure), O.match({ onNone: () => [], onSome: A.of }))
  return {
    value: TableQuery.make({
      where,
      ...getSomesStruct({
        orderBy: O.flatMap(sort, Result.getSuccess),
        search: O.flatMap(search, Result.getSuccess)
      }),
      within: ranges
    }),
    refused: A.flatten([
      failure(sort),
      failure(search),
      failure(join),
      failure(whole),
      O.isSome(fromWhole) ? besideWhole : A.getFailures(chips),
      A.getFailures(within),
      secondKeys(entries, options.prefix, queryKeys)
    ])
  }
})

/**
 * Writes a table's query as address keys. The compact keys are written only when they read back as exactly this
 * query; otherwise the sort goes as JSON (as today's does) and the tree whole in `where`. So a query always comes back
 * from the address as it went in.
 *
 * @category rules
 */
export const writeQuery: {
  (options: QueryAddressOptions): (query: TableQuery) => ReadonlyArray<AddressEntry>
  (query: TableQuery, options: QueryAddressOptions): ReadonlyArray<AddressEntry>
} = dual(2, (query: TableQuery, options: QueryAddressOptions): ReadonlyArray<AddressEntry> => {
  const same = (entries: ReadonlyArray<AddressEntry>) => {
    const back = readQuery(entries, options)
    return (
      A.isReadonlyArrayEmpty(back.refused) &&
      sameOrdering(back.value.orderBy, query.orderBy) &&
      back.value.search === query.search &&
      sameFilter(back.value.where, query.where)
    )
  }
  const whole = writeWhole(query, options)
  const ranges = withinEntries(query, options)
  return O.match(A.findFirst([writeCompact(query, options, true), writeCompact(query, options, false)], same), {
    onNone: () => A.appendAll(whole, ranges),
    onSome: (entries) => A.appendAll(entries, ranges)
  })
})

// -----------------------------------------------------------------------------
// The view
// -----------------------------------------------------------------------------

const pinText = (pin: ColumnPin): string =>
  ColumnPin.match(pin, { Start: () => "start", End: () => "end", None: () => "" })

const hiddenOf = (view: TableView): ReadonlyArray<string> =>
  A.map(
    A.filter(view.columns, (column) => column.hidden),
    (column) => column.property
  )

const pinsOf = (view: TableView): ReadonlyArray<string> =>
  A.map(
    A.filter(view.columns, (column) => !ColumnPin.is.None(column.pin)),
    (column) => `${column.property}.${pinText(column.pin)}`
  )

// Each formatted column as `<column>.<choice id>`; an id holds dots of its own, so it is read back at the first one.
const formatsOf = (view: TableView): ReadonlyArray<string> =>
  A.flatMap(view.columns, (column) =>
    column.format.pipe(
      O.toArray,
      A.map((id) => `${column.property}.${id}`)
    )
  )

// Each column with a calculation under it as `<column>.<calculation>` (`unitCost.Sum`).
const totalsOf = (view: TableView): ReadonlyArray<string> =>
  A.flatMap(view.columns, (column) =>
    column.total.pipe(
      O.toArray,
      A.map((total) => `${column.property}.${total}`)
    )
  )

/** The `coverage` key's one value: the coverage line is on. */
const coverageOn = "on"

/** The `icons` key's one value: the headings show their type icons. */
const iconsOn = "on"

// One level of a closed group's path as a list's item: Not set's empty text is quoted, so it reads back as itself.
const pathItemText = (text: string): string => (Str.isEmpty(text) ? '""' : listText([text]))

// The closed groups as one list, each path a list of its levels' texts quoted as one item.
const closedText = (view: TableView): string =>
  listText(A.map(view.closed, (path) => A.join(A.map(path, pathItemText), ",")))

const sameList: {
  (b: ReadonlyArray<string>): (a: ReadonlyArray<string>) => boolean
  (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean
} = dual(
  2,
  (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
    a.length === b.length && A.every(a, (item, index) => item === b[index])
)

// An empty list writes no key, so `?hide=` never stays in the address. Every column shown where the table opened with
// some hidden is written as `show`, the columns shown that it opened hidden, so the view is still kept. No held column
// where it opened with some held writes no key and reads back as opened (no control of the screen reaches it).
const listKey: {
  (key: ViewKey, list: ReadonlyArray<string>): (prefix: string) => ReadonlyArray<AddressEntry>
  (prefix: string, key: ViewKey, list: ReadonlyArray<string>): ReadonlyArray<AddressEntry>
} = dual(3, (prefix: string, key: ViewKey, list: ReadonlyArray<string>): ReadonlyArray<AddressEntry> =>
  A.isReadonlyArrayEmpty(list) ? [] : [[keyOf(prefix, key), A.join(list, ",")] as const]
)

const namesIn = (columns: ReadonlyArray<ColumnView>): ReadonlyArray<string> =>
  A.map(columns, (column) => column.property)

// The order the view's columns would have from the table's opening order and the view's `pin` key alone: `pin` is a
// set, so its columns keep the definition's order within their group, whatever order the key names them in. An
// address written before `order` read so, and still does; an order the pins alone do not give is kept by `order`.
const orderFromPins: {
  (base: TableView): (view: TableView) => ReadonlyArray<string>
  (view: TableView, base: TableView): ReadonlyArray<string>
} = dual(2, (view: TableView, base: TableView): ReadonlyArray<string> =>
  namesIn(
    groupByPin(
      TableView.make(
        Struct.assign(base, {
          columns: A.map(base.columns, (column) =>
            O.match(
              A.findFirst(view.columns, (found) => found.property === column.property),
              {
                onNone: () => column,
                onSome: ({ pin }) => ColumnView.make(Struct.assign(column, { pin }))
              }
            )
          )
        })
      )
    ).columns
  )
)

// Each column sized apart from how the table opened as `<column>.<pixels>` (`unitCost.144`).
const widthsOf: {
  (base: TableView): (view: TableView) => ReadonlyArray<string>
  (view: TableView, base: TableView): ReadonlyArray<string>
} = dual(2, (view: TableView, base: TableView): ReadonlyArray<string> =>
  A.flatMap(view.columns, (column) => {
    const opened = O.flatMap(
      A.findFirst(base.columns, (found) => found.property === column.property),
      (found) => found.width
    )
    return O.isSome(column.width) && !O.contains(opened, column.width.value)
      ? [`${column.property}.${column.width.value}`]
      : []
  })
)

/**
 * Writes a view as address keys: `hide`, the hidden columns (`show`, the ones it opened hidden, when none is),
 * `pin`, the held ones (`name.start`), `format`, the formatted ones (`quantityOnHand.Number.Scale.Thousands`, an
 * id with a comma quoted as a list's item), `total`, the calculations under the columns (`unitCost.Sum`),
 * `coverage=on`, the coverage line, `icons=on`, the headings' type icons, `group`, the columns the rows are grouped by
 * (`category,uom`), and `closed`, the
 * closed groups (each path a list quoted as one item: `"components,BX"`), `order`, every column in the view's order
 * (only when it is not the order the table opened with and the held columns give), and `width`, each column sized apart
 * from how it opened (`unitCost.144`), each only when it differs from the view the table opened with. An empty list
 * writes no key.
 *
 * @category rules
 */
export const writeView: {
  (options: ViewAddressOptions): (view: TableView) => ReadonlyArray<AddressEntry>
  (view: TableView, options: ViewAddressOptions): ReadonlyArray<AddressEntry>
} = dual(2, (view: TableView, options: ViewAddressOptions): ReadonlyArray<AddressEntry> => {
  const hidden = hiddenOf(view)
  const openedHidden = hiddenOf(options.base)
  // While the view only shows columns the table opened hidden, it is written as `show`, those columns; once it hides
  // one the table opened shown, as `hide`, every hidden column. The key depends on the view alone, never on which
  // control changed it, so an address opened with `show` keeps `show`.
  const onlyShows = A.every(hidden, (name) => A.contains(openedHidden, name))
  return A.appendAll(
    sameList(hidden, openedHidden)
      ? []
      : onlyShows
        ? listKey(
            options.prefix,
            "show",
            A.filter(openedHidden, (name) => !A.contains(hidden, name))
          )
        : listKey(options.prefix, "hide", hidden),
    A.appendAll(
      sameList(pinsOf(view), pinsOf(options.base)) ? [] : listKey(options.prefix, "pin", pinsOf(view)),
      A.appendAll(
        sameList(formatsOf(view), formatsOf(options.base)) || A.isReadonlyArrayEmpty(formatsOf(view))
          ? []
          : [[keyOf(options.prefix, "format"), listText(formatsOf(view))] as const],
        A.appendAll(
          sameList(totalsOf(view), totalsOf(options.base)) ? [] : listKey(options.prefix, "total", totalsOf(view)),
          A.appendAll(
            view.coverage && !options.base.coverage ? [[keyOf(options.prefix, "coverage"), coverageOn] as const] : [],
            A.appendAll(
              view.typeIcons && !options.base.typeIcons ? [[keyOf(options.prefix, "icons"), iconsOn] as const] : [],
              A.appendAll(
                sameList(view.groupBy, options.base.groupBy) ? [] : listKey(options.prefix, "group", view.groupBy),
                A.appendAll(
                  A.isReadonlyArrayEmpty(view.closed)
                    ? []
                    : [[keyOf(options.prefix, "closed"), closedText(view)] as const],
                  A.appendAll(
                    // A view out of its held groups (none a gesture makes) is written as it is drawn, grouped.
                    sameList(namesIn(groupByPin(view).columns), orderFromPins(view, options.base))
                      ? []
                      : listKey(options.prefix, "order", namesIn(groupByPin(view).columns)),
                    listKey(options.prefix, "width", widthsOf(view, options.base))
                  )
                )
              )
            )
          )
        )
      )
    )
  )
})

const namesOf = (text: string): ReadonlyArray<string> => (Str.isEmpty(text) ? [] : Str.split(text, ","))

// Whether an earlier part of a `<column>.<choice>` list names the same column: a column has one format and one
// calculation, so a second is refused and the first kept.
const namedBefore: {
  (index: number, name: string): (parts: ReadonlyArray<string>) => boolean
  (parts: ReadonlyArray<string>, index: number, name: string): boolean
} = dual(3, (parts: ReadonlyArray<string>, index: number, name: string): boolean =>
  A.some(A.take(parts, index), (part) => Str.startsWith(`${name}.`)(part))
)

// The sides an address may pin a column to, by their names in it.
const pinSides: R.ReadonlyRecord<string, Exclude<ColumnPin, "None">> = { start: "Start", end: "End" }

// A link pins to the start only: a pin to the end only repeats a column the table holds there, and a pin to the start
// cannot move a column the table holds at the end. Each says why it is refused.
const pinRefusals: {
  readonly [K in Exclude<ColumnPin, "None">]: {
    readonly refused: (heldAtEnd: boolean) => boolean
    readonly why: string
  }
} = {
  Start: { refused: (heldAtEnd) => heldAtEnd, why: "pins a column this table holds at the end" },
  End: { refused: (heldAtEnd) => !heldAtEnd, why: "pins to the end, which a link cannot" }
}

// One known column's pin read from the address, or why it is refused.
const pinRead: {
  (
    name: string,
    pin: Exclude<ColumnPin, "None">,
    heldAtEnd: boolean
  ): (part: string) => Result.Result<readonly [string, ColumnPin], string>
  (
    part: string,
    name: string,
    pin: Exclude<ColumnPin, "None">,
    heldAtEnd: boolean
  ): Result.Result<readonly [string, ColumnPin], string>
} = dual(
  4,
  (
    part: string,
    name: string,
    pin: Exclude<ColumnPin, "None">,
    heldAtEnd: boolean
  ): Result.Result<readonly [string, ColumnPin], string> => {
    const refusal = pinRefusals[pin]
    return refusal.refused(heldAtEnd) ? Result.fail(`pin: "${part}" ${refusal.why}`) : Result.succeed([name, pin])
  }
)

/**
 * Reads a view from the address over the view the table opened with: `hide` says every hidden column (else `show`, the
 * columns shown that it opened hidden), `pin` every held one, `format` every formatted one, `total` every calculation
 * under a column, `coverage=on` the coverage line, `icons=on` the headings' type icons, `group` the columns the rows are grouped by, `closed` the closed
 * groups, `order` the columns' order (a column it leaves out keeps the table's order after the ones it names, so a link
 * still opens when the table gains a column), `width` each column's width. A name the table does not have, a format or
 * a calculation its column does not offer, another `coverage` or `icons`, a column that may not be grouped (a list, a group of
 * fields) or one grouped twice, a column ordered twice, a width that is not a whole number from 48 to 800, a second
 * width of a column, a pin to the end (a link pins to the start only; a column the definition holds at the end stays
 * there, so a pin of it to the start is refused too) or a key said twice (its first is read), is refused with why; the rest still apply. A closed path that names no group is kept harmlessly.
 * The columns come out grouped by where they are held.
 *
 * @category rules
 */
export const readView: {
  (options: ViewAddressOptions): (entries: ReadonlyArray<AddressEntry>) => AddressRead<TableView>
  (entries: ReadonlyArray<AddressEntry>, options: ViewAddressOptions): AddressRead<TableView>
} = dual(2, (entries: ReadonlyArray<AddressEntry>, options: ViewAddressOptions): AddressRead<TableView> => {
  const at = textAt({ entries, prefix: options.prefix })
  const known = (name: string) => A.some(options.base.columns, (column) => column.property === name)
  // `hide` names every hidden column; `show` the columns shown that the table opened hidden.
  const shown = O.map(at("show"), namesOf)
  const hidden = at("hide").pipe(
    O.map(namesOf),
    O.orElse(() => O.map(shown, (names) => A.filter(hiddenOf(options.base), (name) => !A.contains(names, name))))
  )
  // Decided (a link cannot pin a column to the end): `<column>.end` is refused with a note, unless the table's own
  // definition holds that column at the end, which the address then only repeats; `<column>.start` of such a column
  // cannot move it, so it is refused with a note too.
  const heldAtEnd = (name: string) =>
    A.some(options.base.columns, (column) => column.property === name && ColumnPin.is.End(column.pin))
  const pins = O.map(at("pin"), (text) =>
    A.map(namesOf(text), (part): Result.Result<readonly [string, ColumnPin], string> => {
      const { name, suffix } = splitAddressField(part, Str.lastIndexOf("."))
      return O.match(suffix, {
        onNone: () => Result.fail(`pin: "${part}"`),
        onSome: (side) =>
          R.get(pinSides, side).pipe(
            O.filter(() => known(name)),
            O.match({
              onNone: () => Result.fail(`pin: "${part}"`),
              onSome: (pin) => pinRead(part, name, pin, heldAtEnd(name))
            })
          )
      })
    })
  )
  const refusedHidden = O.match(hidden, {
    onNone: () => [],
    onSome: (names) =>
      A.map(
        A.filter(names, (name) => !known(name)),
        (name) => `hide: no column "${name}"`
      )
  })
  const refusedShown = O.match(shown, {
    onNone: () => [],
    onSome: (names) =>
      A.map(
        A.filter(names, (name) => !known(name)),
        (name) => `show: no column "${name}"`
      )
  })
  const pinned = O.map(pins, A.getSuccesses)
  const choicesOf = (name: string): ReadonlyArray<FormatChoiceId> =>
    O.fromUndefinedOr(options.formats).pipe(
      O.flatMap((columns) => A.findFirst(columns, (column) => column.property === name)),
      O.match({ onNone: () => [], onSome: (column) => column.choices })
    )
  const formats = O.map(at("format"), (text) =>
    A.map(readList(text), (part, index): Result.Result<readonly [string, FormatChoiceId], string> => {
      const { name, suffix } = splitAddressField(part, Str.indexOf("."))
      return !known(name)
        ? Result.fail(`format: no column "${name}"`)
        : namedBefore(readList(text), index, name)
          ? Result.fail(`format: "${part}" is a second format of ${name}`)
          : O.match(
              A.findFirst(choicesOf(name), (choice) => O.contains(suffix, choice)),
              {
                onNone: () => Result.fail(`format: "${part}" is not a format of ${name}`),
                onSome: (choice) => Result.succeed([name, choice] as const)
              }
            )
    })
  )
  const formatted = O.map(formats, A.getSuccesses)
  const calculationsOf = (name: string): ReadonlyArray<Calculation> =>
    O.fromUndefinedOr(options.totals).pipe(
      O.flatMap((columns) => A.findFirst(columns, (column) => column.property === name)),
      O.match({ onNone: () => [], onSome: (column) => column.calculations })
    )
  const totals = O.map(at("total"), (text) =>
    A.map(namesOf(text), (part, index): Result.Result<readonly [string, Calculation], string> => {
      const { name, suffix } = splitAddressField(part, Str.indexOf("."))
      return !known(name)
        ? Result.fail(`total: no column "${name}"`)
        : namedBefore(namesOf(text), index, name)
          ? Result.fail(`total: "${part}" is a second calculation of ${name}`)
          : O.match(
              A.findFirst(calculationsOf(name), (offered) => O.contains(suffix, offered)),
              {
                onNone: () => Result.fail(`total: "${part}" is not a calculation of ${name}`),
                onSome: (offered) => Result.succeed([name, offered] as const)
              }
            )
    })
  )
  const totalled = O.map(totals, A.getSuccesses)
  const coverage = O.map(at("coverage"), (text) =>
    text === coverageOn ? Result.succeed(true) : Result.fail(`coverage: "${text}"`)
  )
  const icons = O.map(at("icons"), (text) =>
    text === iconsOn ? Result.succeed(true) : Result.fail(`icons: "${text}"`)
  )
  const groups = O.map(at("group"), (text) =>
    A.map(namesOf(text), (name, index): Result.Result<PropertyApiName, string> =>
      !known(name)
        ? Result.fail(`group: no column "${name}"`)
        : !O.exists(O.fromUndefinedOr(options.groupable), (groupable) => A.contains(groupable, name))
          ? Result.fail(`group: rows are not grouped by "${name}" (a list or a group of fields)`)
          : A.contains(A.take(namesOf(text), index), name)
            ? Result.fail(`group: "${name}" twice`)
            : Result.succeed(PropertyApiName.make(name))
    )
  )
  const grouped = O.map(groups, A.getSuccesses)
  const closed = O.map(at("closed"), (text) =>
    A.filterMap(readList(text), (item) => {
      const path = readList(item)
      return A.isReadonlyArrayNonEmpty(path) ? Result.succeed(path) : Result.failVoid
    })
  )
  const ordering = O.map(at("order"), (text) =>
    A.map(namesOf(text), (name, index): Result.Result<string, string> =>
      !known(name)
        ? Result.fail(`order: no column "${name}"`)
        : A.contains(A.take(namesOf(text), index), name)
          ? Result.fail(`order: "${name}" twice`)
          : Result.succeed(name)
    )
  )
  // Every column of the base is named or left out, so the list is never empty; the base is the fallback all the same.
  const named = (names: ReadonlyArray<string>): ReadonlyArray<ColumnView> =>
    A.appendAll(
      A.filterMap(names, (name) =>
        Result.fromOption(
          A.findFirst(options.base.columns, (column) => column.property === name),
          () => undefined
        )
      ),
      A.filter(options.base.columns, (column) => !A.contains(names, column.property))
    )
  const ordered = ordering.pipe(O.map(A.getSuccesses), O.map(named), O.filter(A.isReadonlyArrayNonEmpty))
  const isWidth = S.is(ColumnWidth)
  const sizes = O.map(at("width"), (text) =>
    A.map(namesOf(text), (part, index): Result.Result<readonly [string, ColumnWidth], string> => {
      const { name, suffix } = splitAddressField(part, Str.lastIndexOf("."))
      const pixels = suffix.pipe(
        O.filter((digits) => /^\d{1,4}$/.test(digits)),
        O.map(Number),
        O.filter(isWidth)
      )
      return !known(name)
        ? Result.fail(`width: no column "${name}"`)
        : namedBefore(namesOf(text), index, name)
          ? Result.fail(`width: "${part}" is a second width of ${name}`)
          : O.match(pixels, {
              onNone: () => Result.fail(`width: "${part}" is not a width from 48 to 800`),
              onSome: (width) => Result.succeed([name, width] as const)
            })
    })
  )
  const sized = O.map(sizes, A.getSuccesses)
  const layOut = (columns: A.NonEmptyReadonlyArray<ColumnView>): A.NonEmptyReadonlyArray<ColumnView> =>
    A.map(columns, (column) =>
      ColumnView.make(
        Struct.assign(column, {
          width: O.match(sized, {
            onNone: () => column.width,
            onSome: (found) =>
              A.findFirst(found, ([name]) => name === column.property).pipe(
                O.map(([, pixels]) => pixels),
                O.orElse(() => column.width)
              )
          })
        })
      )
    )
  const laidOut = O.match(ordered, {
    onNone: () => layOut(options.base.columns),
    onSome: layOut
  })
  return {
    // Grouped by where the columns are held: in the `order` key's order where there is one, else in the definition's
    // order, as an address written before `order` read (`pin` names a set, not an order).
    value: groupByPin(
      TableView.make({
        columns: A.map(laidOut, (column) =>
          ColumnView.make(
            Struct.assign(column, {
              hidden: O.match(hidden, {
                onNone: () => column.hidden,
                onSome: (names) => A.contains(names, column.property)
              }),
              // A column the definition holds at the end stays there, whatever the `pin` key names.
              pin: O.match(pinned, {
                onNone: () => column.pin,
                onSome: (found) =>
                  ColumnPin.is.End(column.pin)
                    ? column.pin
                    : O.match(
                        A.findFirst(found, ([name]) => name === column.property),
                        {
                          onNone: () => ColumnPin.Enum.None,
                          onSome: ([, pin]) => pin
                        }
                      )
              }),
              format: O.match(formatted, {
                onNone: () => column.format,
                onSome: (found) =>
                  O.map(
                    A.findFirst(found, ([name]) => name === column.property),
                    ([, id]) => id
                  )
              }),
              total: O.match(totalled, {
                onNone: () => column.total,
                onSome: (found) =>
                  O.map(
                    A.findFirst(found, ([name]) => name === column.property),
                    ([, calculation]) => calculation
                  )
              })
            })
          )
        ),
        coverage: options.base.coverage,
        typeIcons: options.base.typeIcons,
        groupBy: options.base.groupBy,
        closed: options.base.closed,
        ...getSomesStruct({
          coverage: O.flatMap(coverage, O.getSuccess),
          typeIcons: O.flatMap(icons, O.getSuccess),
          groupBy: grouped,
          closed
        })
      })
    ),
    refused: A.appendAll(
      A.appendAll(A.appendAll(refusedHidden, refusedShown), O.match(pins, { onNone: () => [], onSome: A.getFailures })),
      A.appendAll(
        A.appendAll(
          O.match(formats, { onNone: () => [], onSome: A.getFailures }),
          O.match(totals, { onNone: () => [], onSome: A.getFailures })
        ),
        A.appendAll(
          O.match(coverage, { onNone: () => [], onSome: (read) => read.pipe(Result.getFailure, O.toArray) }),
          A.appendAll(
            A.appendAll(
              O.match(icons, { onNone: () => [], onSome: (read) => read.pipe(Result.getFailure, O.toArray) }),
              O.match(groups, { onNone: () => [], onSome: A.getFailures })
            ),
            A.appendAll(
              O.match(ordering, { onNone: () => [], onSome: A.getFailures }),
              A.appendAll(
                O.match(sizes, { onNone: () => [], onSome: A.getFailures }),
                secondKeys(entries, options.prefix, ViewKey.literals)
              )
            )
          )
        )
      )
    )
  }
})
