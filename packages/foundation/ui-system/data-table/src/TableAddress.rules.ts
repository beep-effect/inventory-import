/**
 * A table's query and view in the page's address, and back: today's compact keys (`sort=sku.asc,name.desc`,
 * `joinOperator=or`, `search=steel`, one key a filtered column, `category=in.Supplies,Packaging`), with no page key,
 * under the table's prefix, and the view's `hide` (or `show`), `pin`, `format`, `total` and `coverage` where they
 * differ from the view the table opened with. A tree the compact keys cannot write back exactly goes whole in `where`,
 * as base64url JSON. A bad key is refused with its reason and read as if it were absent; a page a link of a list that
 * had pages names (`pageKeys`) is set aside with a note that the list no longer has pages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import { dual, identity, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Base64Url from "effect/encoding/Base64Url"

import { withStatics } from "@beep/schema/SchemaUtils"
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

import type { PropertyDescription } from "./Metadata.rules.ts"
import { conditionOfDraft, fromFilter, operandOf, toFilter } from "./QueryEdit.rules.ts"
import { operatorNames } from "./TableAddress.data.ts"
import { groupByPin } from "./TableView.rules.ts"
import { readTrimmed } from "./Text.rules.ts"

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
  /**
   * The keys with which a link of the list's paged days names a page (`page`, `perPage`): each one an address holds is
   * set aside with a note that the list no longer has pages, the rest of the address still read, and the next write
   * of the query drops it. None given: such a key is not the table's, and is left alone.
   */
  readonly pageKeys?: ReadonlyArray<string>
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
 * @category predicates
 */
export const ownsQueryKey: {
  /**
   * Data-last: the table's options first, for a check asked of each key of the address.
   *
   * **Example** (Tell the table's keys from the page's)
   *
   * ```ts
   * import { ownsQueryKey } from "@inventory/data-table/TableAddress.rules"
   *
   * const owns = ownsQueryKey({ prefix: "items", columns: [] })
   * const keys = [owns("items.search"), owns("tab")]
   * keys // => [true, false]
   * ```
   */
  (options: QueryAddressOptions): (key: string) => boolean
  /**
   * Data-first: the key and the table's options.
   *
   * **Example** (The sort key under a prefix)
   *
   * ```ts
   * import { ownsQueryKey } from "@inventory/data-table/TableAddress.rules"
   *
   * ownsQueryKey("items.sort", { prefix: "items", columns: [] }) // => true
   * ```
   */
  (key: string, options: QueryAddressOptions): boolean
} = dual(
  2,
  (key: string, options: QueryAddressOptions): boolean =>
    A.some(queryKeys, (own) => keyOf(options.prefix, own) === key) ||
    A.some(options.columns, (column) => keyOf(options.prefix, column.property.name) === key) ||
    O.exists(O.fromUndefinedOr(options.pageKeys), (pages) =>
      A.some(pages, (page) => keyOf(options.prefix, page) === key)
    )
)

/**
 * Whether an address key is one the table's view writes.
 *
 * @category predicates
 */
export const ownsViewKey: {
  /**
   * Data-last: the prefix first, for a check asked of each key of the address.
   *
   * **Example** (The view's keys under a prefix)
   *
   * ```ts
   * import { ownsViewKey } from "@inventory/data-table/TableAddress.rules"
   *
   * const owns = ownsViewKey("items")
   * const keys = [owns("items.hide"), owns("items.search")]
   * keys // => [true, false]
   * ```
   */
  (prefix: string): (key: string) => boolean
  /**
   * Data-first: the key and the prefix.
   *
   * **Example** (With no prefix)
   *
   * ```ts
   * import { ownsViewKey } from "@inventory/data-table/TableAddress.rules"
   *
   * ownsViewKey("pin", "") // => true
   * ```
   */
  (key: string, prefix: string): boolean
} = dual(2, (key: string, prefix: string): boolean => A.some(viewKeys, (own) => keyOf(prefix, own) === key))

/**
 * The address with the keys `owns` names replaced by `written`, every other key kept in its place.
 *
 * @category combinators
 */
export const replaceOwned: {
  /**
   * Data-last: which keys are owned and what is written in their place first, for a pipe from the address.
   *
   * **Example** (Write the search, keep the page's own key)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ownsQueryKey, replaceOwned } from "@inventory/data-table/TableAddress.rules"
   *
   * const owns = ownsQueryKey({ prefix: "items", columns: [] })
   * pipe(
   *   [
   *     ["tab", "2"],
   *     ["items.search", "nut"]
   *   ],
   *   replaceOwned(owns, [["items.search", "bolt"]])
   * ) // => [["tab", "2"], ["items.search", "bolt"]]
   * ```
   */
  (
    owns: (key: string) => boolean,
    written: ReadonlyArray<AddressEntry>
  ): (current: ReadonlyArray<AddressEntry>) => ReadonlyArray<AddressEntry>
  /**
   * Data-first: the address, which keys are owned and what is written in their place.
   *
   * **Example** (Clear the view's keys)
   *
   * ```ts
   * import { ownsViewKey, replaceOwned } from "@inventory/data-table/TableAddress.rules"
   *
   * replaceOwned(
   *   [
   *     ["hide", "cost"],
   *     ["tab", "2"]
   *   ],
   *   ownsViewKey(""),
   *   []
   * ) // => [["tab", "2"]]
   * ```
   */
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

const needsQuotes = (value: string): boolean =>
  Str.includes(",")(value) || Str.includes('"')(value) || O.exists(readTrimmed(value), (bare) => bare !== value)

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

// The item read so far as the list keeps it: a quoted one as written, a bare one without the spaces around it.
const itemOf = (at: ListRead): Chunk.Chunk<string> =>
  Chunk.fromIterable(at.wasQuoted ? [at.item] : O.toArray(readTrimmed(at.item)))

// A quote read: inside a quoted item, a quote followed by another is one quote of the item (the second is skipped);
// any other quote opens or closes the quoted item.
const quoteRead: {
  (nextIsQuote: boolean): (at: ListRead) => ListRead
  (at: ListRead, nextIsQuote: boolean): ListRead
} = dual(2, (at: ListRead, nextIsQuote: boolean): ListRead =>
  at.quoted && nextIsQuote ? { ...at, item: `${at.item}"`, skip: true } : { ...at, quoted: !at.quoted, wasQuoted: true }
)

// One character of a list read: the second of two quotes is skipped, a quote is read as `quoteRead` says, a comma
// outside quotes ends the item, and any other character is part of it.
const unitRead =
  (units: ReadonlyArray<string>) =>
  (at: ListRead, unit: string, index: number): ListRead => {
    if (at.skip) return { ...at, skip: false }
    if (unit === '"') return quoteRead(at, units[index + 1] === '"')
    if (unit === "," && !at.quoted)
      return { ...at, items: Chunk.appendAll(at.items, itemOf(at)), item: "", wasQuoted: false }
    return { ...at, item: `${at.item}${unit}` }
  }

const readList = (text: string): ReadonlyArray<string> => {
  const units = Str.split(text, "")
  const end = A.reduce(units, listStart, unitRead(units))
  return Str.isEmpty(text) ? [] : end.items.pipe(Chunk.appendAll(itemOf(end)), Chunk.toReadonlyArray)
}

// -----------------------------------------------------------------------------
// A condition's text
// -----------------------------------------------------------------------------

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

// A list of exactly two items, as a range's two ends.
const readPair = S.decodeUnknownOption(S.Tuple([S.String, S.String]))

// A part split at a dot that is not its first character: the name before the dot and the rest after it.
const splitAt =
  (find: (part: string) => O.Option<number>) =>
  (part: string): O.Option<readonly [string, string]> =>
    find(part).pipe(
      O.filter((dot) => dot > 0),
      O.map((dot) => [Str.slice(0, dot)(part), Str.slice(dot + 1)(part)] as const)
    )
const atFirstDot = splitAt(Str.indexOf("."))
const atLastDot = splitAt(Str.lastIndexOf("."))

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

// A comparison of two values (a range), in the order the address gives them.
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
    return O.match(readPair(items), {
      onNone: () => Result.fail(`${column.property.name}: "${name}" needs two values`),
      onSome: ([first, second]) =>
        Result.flatMap(Result.all([read(first), read(second)]), ([from, to]) =>
          // The ends in order, as the filter menu holds them: never swapped silently, never a range that keeps nothing.
          Result.match(conditionOfDraft(column, operator, [first, second]), {
            onSuccess: () => Result.succeed(Condition.cases.Two.make({ property, operator, from, to })),
            onFailure: () => Result.fail(`${column.property.name}: "${first}" is after "${second}"`)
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

const FilterJson = S.fromJsonString(FilterModel.ObjectFilter).pipe(
  withStatics((schema) => ({
    encodeResult: S.encodeResult(schema),
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)

const filterText = (filter: ObjectFilter): O.Option<string> =>
  FilterJson.encodeResult(filter).pipe(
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
              try: () => Result.mapError(FilterJson.decodeUnknownResult(json), () => "where: not a filter"),
              catch: () => "where: not a filter"
            }),
            identity
          )
        )
      )

// Two writings compared, one that could not be written the same as another that could not.
const sameText = O.makeEquivalence(Str.Equivalence)

const sameFilter: {
  (b: O.Option<ObjectFilter>): (a: O.Option<ObjectFilter>) => boolean
  (a: O.Option<ObjectFilter>, b: O.Option<ObjectFilter>): boolean
} = dual(2, (a: O.Option<ObjectFilter>, b: O.Option<ObjectFilter>): boolean =>
  O.isNone(a) || O.isNone(b) ? O.isNone(a) && O.isNone(b) : sameText(filterText(a.value), filterText(b.value))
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

const orderingOfText = (text: string): Result.Result<ReadonlyArray<PropertyOrdering>, string> =>
  Str.startsWith("[")(text)
    ? Result.mapError(decodeOrderingJson(text), () => "sort: not a list of sort keys")
    : Result.all(
        A.map(Str.split(text, ","), (part): Result.Result<PropertyOrdering, string> => {
          const keyed = O.filter(atLastDot(part), ([, suffix]) => suffix === "asc" || suffix === "desc")
          const property = O.match(keyed, { onNone: () => part, onSome: ([name]) => name })
          return Str.isEmpty(property)
            ? Result.fail("sort: a key names no column")
            : Result.succeed(
                PropertyOrdering.make({
                  property: PropertyApiName.make(property),
                  direction: O.map(keyed, ([, suffix]) => (suffix === "desc" ? ("Desc" as const) : ("Asc" as const)))
                })
              )
        })
      )

const sameOrdering: {
  (b: ReadonlyArray<PropertyOrdering>): (a: ReadonlyArray<PropertyOrdering>) => boolean
  (a: ReadonlyArray<PropertyOrdering>, b: ReadonlyArray<PropertyOrdering>): boolean
} = dual(2, (a: ReadonlyArray<PropertyOrdering>, b: ReadonlyArray<PropertyOrdering>): boolean =>
  sameText(Result.getSuccess(encodeOrderingJson(a)), Result.getSuccess(encodeOrderingJson(b)))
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
  // With no dot, the whole text names the column and no range is written after it.
  const [property, range] = O.match(Str.lastIndexOf(".")(text), {
    onNone: () => [text, ""] as const,
    onSome: (at) => [Str.slice(0, at)(text), Str.slice(at + 1)(text)] as const
  })
  return O.match(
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
})

const writeCompact: {
  (options: QueryAddressOptions, compactSort: boolean): (query: TableQuery) => ReadonlyArray<AddressEntry>
  (query: TableQuery, options: QueryAddressOptions, compactSort: boolean): ReadonlyArray<AddressEntry>
} = dual(3, (query: TableQuery, options: QueryAddressOptions, compactSort: boolean): ReadonlyArray<AddressEntry> => {
  // The sort as JSON is written whenever its keys can be (a key the schema cannot encode writes no `sort`).
  const sort: ReadonlyArray<AddressEntry> = A.isReadonlyArrayEmpty(query.orderBy)
    ? []
    : compactSort
      ? [[keyOf(options.prefix, "sort"), sortText(query.orderBy)]]
      : encodeOrderingJson(query.orderBy).pipe(
          Result.getSuccess,
          O.match({ onNone: () => [], onSome: (json) => [[keyOf(options.prefix, "sort"), json]] })
        )
  const search: ReadonlyArray<AddressEntry> = Str.isEmpty(query.search)
    ? []
    : [[keyOf(options.prefix, "search"), query.search]]
  // The tree as column keys where they say it, else whole in `where`.
  const where = O.flatMap(query.where, (tree) =>
    O.orElse(compactWhere(tree, options), () =>
      O.map(filterText(tree), (text): ReadonlyArray<AddressEntry> => [[keyOf(options.prefix, "where"), text]])
    )
  )
  return O.match(where, {
    onNone: () => A.appendAll(sort, search),
    onSome: (entries) => A.appendAll(A.appendAll(sort, search), entries)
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

// The text the address holds under a key of this table, read with the table's prefix: one reading for the query's keys
// and the view's.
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
 * @category converting
 */
export const readQuery: {
  /**
   * Data-last: the table's options first, for a reader of each address.
   *
   * **Example** (Read the search box back)
   *
   * ```ts
   * import { readQuery } from "@inventory/data-table/TableAddress.rules"
   *
   * const read = readQuery({ prefix: "", columns: [] })
   * read([["search", "steel"]]).value.search // => "steel"
   * ```
   */
  (options: QueryAddressOptions): (entries: ReadonlyArray<AddressEntry>) => AddressRead<TableQuery>
  /**
   * Data-first: the address and the table's options.
   *
   * **Example** (An address with none of the table's keys reads the query of a table nobody asked anything of)
   *
   * ```ts
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { readQuery } from "@inventory/data-table/TableAddress.rules"
   *
   * readQuery([["tab", "2"]], { prefix: "items", columns: [] }).value // => TableQuery.empty
   * ```
   */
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
  const fromWhole = O.flatMap(whole, Result.getSuccess)
  const read = A.getSuccesses(chips)
  // The column keys joined by `joinOperator`, and by and when it is not said (or refused).
  const joinedRead = (): ObjectFilter =>
    join.pipe(
      O.flatMap(Result.getSuccess),
      O.match({
        onNone: () => FilterBehavior.every(read),
        onSome: (joined) =>
          Join.match(joined, { Or: () => FilterBehavior.some(read), And: () => FilterBehavior.every(read) })
      })
    )
  const where: O.Option<ObjectFilter> = O.match(fromWhole, {
    onSome: O.some,
    onNone: () => (A.isReadonlyArrayEmpty(read) ? O.none() : O.some(joinedRead()))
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
    // A sort or search the address does not say (or says wrongly) is left to the query's own starting value.
    value: TableQuery.make({
      where,
      within: ranges,
      ...sort.pipe(O.flatMap(Result.getSuccess), O.match({ onNone: () => ({}), onSome: (orderBy) => ({ orderBy }) })),
      ...search.pipe(
        O.flatMap(Result.getSuccess),
        O.match({ onNone: () => ({}), onSome: (text) => ({ search: text }) })
      )
    }),
    refused: A.flatten([
      // A page a link names is set aside with its note: the list scrolls, so the link opens at the top.
      A.flatMap(O.toArray(O.fromUndefinedOr(options.pageKeys)), (pages) =>
        A.flatMap(pages, (page) =>
          at(page).pipe(
            O.toArray,
            A.map((text) => `${page}: "${text}" names a page, and the list no longer has pages`)
          )
        )
      ),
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
 * @category converting
 */
export const writeQuery: {
  /**
   * Data-last: the table's options first, for a writer of each query.
   *
   * **Example** (Write the search under the table's prefix)
   *
   * ```ts
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { setSearch } from "@inventory/data-table/QueryEdit.rules"
   * import { writeQuery } from "@inventory/data-table/TableAddress.rules"
   *
   * const write = writeQuery({ prefix: "items", columns: [] })
   * write(setSearch(TableQuery.empty, "bolt")) // => [["items.search", "bolt"]]
   * ```
   */
  (options: QueryAddressOptions): (query: TableQuery) => ReadonlyArray<AddressEntry>
  /**
   * Data-first: the query and the table's options.
   *
   * **Example** (A query nobody asked anything of writes no key)
   *
   * ```ts
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { writeQuery } from "@inventory/data-table/TableAddress.rules"
   *
   * writeQuery(TableQuery.empty, { prefix: "items", columns: [] }) // => []
   * ```
   */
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
  // The first writing that reads back as this query; the tree whole, which always holds it, is the last one tried.
  return A.appendAll(
    A.headNonEmpty(
      A.append(
        A.filter([writeCompact(query, options, true), writeCompact(query, options, false)], same),
        writeWhole(query, options)
      )
    ),
    withinEntries(query, options)
  )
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
            ColumnView.make(
              Struct.assign(column, {
                pin: O.match(
                  A.findFirst(view.columns, (found) => found.property === column.property),
                  { onNone: () => column.pin, onSome: (found) => found.pin }
                )
              })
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
    return O.match(column.width, {
      onNone: () => [],
      onSome: (width) => (O.exists(opened, (was) => was === width) ? [] : [`${column.property}.${width}`])
    })
  })
)

/** A view and the options it is written against, the one value each key's writer reads. */
type ViewWrite = { readonly view: TableView; readonly options: ViewAddressOptions }

/**
 * The `hide` or `show` key. While the view only shows columns the table opened hidden, it is written as `show`, those
 * columns; once it hides one the table opened shown, as `hide`, every hidden column. The key depends on the view
 * alone, never on which control changed it, so an address opened with `show` keeps `show`.
 */
const hiddenEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> => {
  const hidden = hiddenOf(view)
  const openedHidden = hiddenOf(options.base)
  if (sameList(hidden, openedHidden)) return []
  return A.every(hidden, (name) => A.contains(openedHidden, name))
    ? listKey(
        options.prefix,
        "show",
        A.filter(openedHidden, (name) => !A.contains(hidden, name))
      )
    : listKey(options.prefix, "hide", hidden)
}

/** The `pin` key, the held columns, when they differ from the table's opening. */
const pinEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  sameList(pinsOf(view), pinsOf(options.base)) ? [] : listKey(options.prefix, "pin", pinsOf(view))

/** The `format` key, the formatted columns, when there are some and they differ from the table's opening. */
const formatEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  sameList(formatsOf(view), formatsOf(options.base)) || A.isReadonlyArrayEmpty(formatsOf(view))
    ? []
    : [[keyOf(options.prefix, "format"), listText(formatsOf(view))] as const]

/** The `total` key, the calculations under the columns, when they differ from the table's opening. */
const totalEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  sameList(totalsOf(view), totalsOf(options.base)) ? [] : listKey(options.prefix, "total", totalsOf(view))

/** The `coverage` key, when the view turned coverage on and the table opened without it. */
const coverageEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  view.coverage && !options.base.coverage ? [[keyOf(options.prefix, "coverage"), coverageOn] as const] : []

/** The `icons` key, when the view turned the type icons on and the table opened without them. */
const iconEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  view.typeIcons && !options.base.typeIcons ? [[keyOf(options.prefix, "icons"), iconsOn] as const] : []

/** The `group` key, the grouping columns, when they differ from the table's opening. */
const groupEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  sameList(view.groupBy, options.base.groupBy) ? [] : listKey(options.prefix, "group", view.groupBy)

/** The `closed` key, the closed groups, when any is closed. */
const closedEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  A.isReadonlyArrayEmpty(view.closed) ? [] : [[keyOf(options.prefix, "closed"), closedText(view)] as const]

/**
 * The `order` key, when the columns' order is not the one the pins alone give. A view out of its held groups (none a
 * gesture makes) is written as it is drawn, grouped.
 */
const orderEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  sameList(namesIn(groupByPin(view).columns), orderFromPins(view, options.base))
    ? []
    : listKey(options.prefix, "order", namesIn(groupByPin(view).columns))

/** The `width` key, the columns whose width the view changed. */
const widthEntries = ({ view, options }: ViewWrite): ReadonlyArray<AddressEntry> =>
  listKey(options.prefix, "width", widthsOf(view, options.base))

/** Each key's writer, in the order an address writes the keys. */
const viewEntries: ReadonlyArray<(write: ViewWrite) => ReadonlyArray<AddressEntry>> = [
  hiddenEntries,
  pinEntries,
  formatEntries,
  totalEntries,
  coverageEntries,
  iconEntries,
  groupEntries,
  closedEntries,
  orderEntries,
  widthEntries
]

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
 * @category converting
 */
export const writeView: {
  /**
   * Data-last: the options and the view the table opened with first, for a writer of each view.
   *
   * **Example** (The view the table opened with writes no key)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { writeView } from "@inventory/data-table/TableAddress.rules"
   *
   * const base = TableView.make({ columns: [ColumnView.make({ property: PropertyApiName.make("sku") })] })
   * writeView({ prefix: "items", base })(base) // => []
   * ```
   */
  (options: ViewAddressOptions): (view: TableView) => ReadonlyArray<AddressEntry>
  /**
   * Data-first: the view and the options.
   *
   * **Example** (A hidden column writes `hide`)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { hideColumn } from "@inventory/data-table/TableView.rules"
   * import { writeView } from "@inventory/data-table/TableAddress.rules"
   *
   * const name = PropertyApiName.make("name")
   * const base = TableView.make({
   *   columns: [ColumnView.make({ property: PropertyApiName.make("sku") }), ColumnView.make({ property: name })]
   * })
   * writeView(hideColumn(base, name), { prefix: "", base }) // => [["hide", "name"]]
   * ```
   */
  (view: TableView, options: ViewAddressOptions): ReadonlyArray<AddressEntry>
} = dual(2, (view: TableView, options: ViewAddressOptions): ReadonlyArray<AddressEntry> =>
  A.flatMap(viewEntries, (entries) => entries({ view, options }))
)

const namesOf = (text: string): ReadonlyArray<string> => (Str.isEmpty(text) ? [] : Str.split(text, ","))

// Whether an earlier part of a `<column>.<choice>` list names the same column: a column has one format and one
// calculation, so a second is refused and the first kept.
const namedBefore: {
  (index: number, name: string): (parts: ReadonlyArray<string>) => boolean
  (parts: ReadonlyArray<string>, index: number, name: string): boolean
} = dual(3, (parts: ReadonlyArray<string>, index: number, name: string): boolean =>
  A.some(A.take(parts, index), (part) => Str.startsWith(`${name}.`)(part))
)

// One part of a `<column>.<offer>` list (`format`, `total`): refused when it names no column, a column named before it,
// or an offer the column does not list; read as the column and its offer otherwise. A part with no dot after its first
// character names a column and no offer.
const offeredPart =
  <Offer extends string>(list: {
    readonly key: string
    readonly noun: string
    readonly parts: ReadonlyArray<string>
    readonly known: (name: string) => boolean
    readonly offersOf: (name: string) => ReadonlyArray<Offer>
  }) =>
  (part: string, index: number): Result.Result<readonly [string, Offer], string> => {
    const split = atFirstDot(part)
    const name = O.match(split, { onNone: () => part, onSome: ([column]) => column })
    return !list.known(name)
      ? Result.fail(`${list.key}: no column "${name}"`)
      : namedBefore(list.parts, index, name)
        ? Result.fail(`${list.key}: "${part}" is a second ${list.noun} of ${name}`)
        : O.match(split.pipe(O.flatMap(([, id]) => A.findFirst(list.offersOf(name), (offer) => offer === id))), {
            onNone: () => Result.fail(`${list.key}: "${part}" is not a ${list.noun} of ${name}`),
            onSome: (offer) => Result.succeed([name, offer] as const)
          })
  }

// The values one column's entry lists among the options (its formats, its totals); none where it has no entry.
const listedFor = <Entry extends { readonly property: string }, Value>(input: {
  readonly entries: ReadonlyArray<Entry> | undefined
  readonly name: string
  readonly listed: (entry: Entry) => ReadonlyArray<Value>
}): ReadonlyArray<Value> =>
  O.match(O.fromUndefinedOr(input.entries).pipe(O.flatMap(A.findFirst((entry) => entry.property === input.name))), {
    onNone: () => [],
    onSome: input.listed
  })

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
 * @category converting
 */
export const readView: {
  /**
   * Data-last: the options and the view the table opened with first, for a reader of each address.
   *
   * **Example** (No view key reads the view the table opened with)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { readView } from "@inventory/data-table/TableAddress.rules"
   *
   * const base = TableView.make({ columns: [ColumnView.make({ property: PropertyApiName.make("sku") })] })
   * readView({ prefix: "items", base })([["tab", "2"]]).value // => base
   * ```
   */
  (options: ViewAddressOptions): (entries: ReadonlyArray<AddressEntry>) => AddressRead<TableView>
  /**
   * Data-first: the address and the options.
   *
   * **Example** (Read a hidden column back)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { readView } from "@inventory/data-table/TableAddress.rules"
   *
   * const base = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: PropertyApiName.make("sku") }),
   *     ColumnView.make({ property: PropertyApiName.make("name") })
   *   ]
   * })
   * A.map(readView([["hide", "name"]], { prefix: "", base }).value.columns, (column) => column.hidden) // => [false, true]
   * ```
   */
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
      const held = O.filter(atLastDot(part), ([name, side]) => (side === "start" || side === "end") && known(name))
      return O.match(held, {
        onNone: () => Result.fail(`pin: "${part}"`),
        onSome: ([name, side]) =>
          side === "end" && !heldAtEnd(name)
            ? Result.fail(`pin: "${part}" pins to the end, which a link cannot`)
            : side === "start" && heldAtEnd(name)
              ? Result.fail(`pin: "${part}" pins a column this table holds at the end`)
              : Result.succeed([name, side === "start" ? "Start" : "End"] as const)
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
    listedFor({ entries: options.formats, name, listed: (column) => column.choices })
  const formats = O.map(at("format"), (text) => {
    const parts = readList(text)
    return A.map(parts, offeredPart({ key: "format", noun: "format", parts, known, offersOf: choicesOf }))
  })
  const formatted = O.map(formats, A.getSuccesses)
  const calculationsOf = (name: string): ReadonlyArray<Calculation> =>
    listedFor({ entries: options.totals, name, listed: (column) => column.calculations })
  const totals = O.map(at("total"), (text) => {
    const parts = namesOf(text)
    return A.map(parts, offeredPart({ key: "total", noun: "calculation", parts, known, offersOf: calculationsOf }))
  })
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
        : !O.exists(O.fromUndefinedOr(options.groupable), A.contains(name))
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
  // The columns `order` names first, in its order; the ones it leaves out after them, in the table's order.
  const named = (names: ReadonlyArray<string>): Order.Order<ColumnView> =>
    Order.combine(
      Order.mapInput(Order.Boolean, (column: ColumnView) => !A.contains(names, column.property)),
      Order.mapInput(O.makeOrder(Order.Number), (column: ColumnView) =>
        A.findFirstIndex(names, (name) => name === column.property)
      )
    )
  const ordered: A.NonEmptyReadonlyArray<ColumnView> = O.match(ordering, {
    onNone: () => options.base.columns,
    onSome: (read) => A.sort(options.base.columns, named(A.getSuccesses(read)))
  })
  const isWidth = S.is(ColumnWidth)
  const sizes = O.map(at("width"), (text) =>
    A.map(namesOf(text), (part, index): Result.Result<readonly [string, ColumnWidth], string> => {
      const split = atLastDot(part)
      const name = O.match(split, { onNone: () => part, onSome: ([column]) => column })
      const pixels = split.pipe(
        O.filter(([, digits]) => /^\d{1,4}$/.test(digits)),
        O.map(([, digits]) => Number(digits)),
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
  const laidOut = A.map(ordered, (column) =>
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
  return {
    // Grouped by where the columns are held: in the `order` key's order where there is one, else in the definition's
    // order, as an address written before `order` read (`pin` names a set, not an order).
    // What the address says is laid over the view the table opened with.
    value: groupByPin(
      TableView.make(
        Struct.assign(options.base, {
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
                      : // A column the key does not name is not held.
                        O.match(
                          A.findFirst(found, ([name]) => name === column.property),
                          { onNone: (): ColumnPin => "None", onSome: ([, pin]) => pin }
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
          // `coverage=on` and `icons=on` can only turn the line or the icons on.
          coverage: options.base.coverage || coverage.pipe(O.flatMap(O.getSuccess), O.isSome),
          typeIcons: options.base.typeIcons || icons.pipe(O.flatMap(O.getSuccess), O.isSome),
          ...O.match(grouped, { onNone: () => ({}), onSome: (groupBy) => ({ groupBy }) }),
          ...O.match(closed, { onNone: () => ({}), onSome: (paths) => ({ closed: paths }) })
        })
      )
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
