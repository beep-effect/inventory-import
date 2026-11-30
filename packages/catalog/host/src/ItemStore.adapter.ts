/**
 * The Items table's questions, answered in SQL: one page of an organization's items, searched, sorted and
 * filtered, and what the table's filters can offer. The one rule not to break: nothing from the request is ever SQL
 * text. A column id becomes a column only through the fixed tables below, every value is a bound parameter, and the
 * organization's condition and the search are AND-ed outside the filters' group, so an "or" between filters can never
 * reach another organization or bring back an item the search left out. `ItemSearchText` in
 * the catalog contract decides what a search word matches. This file applies that decision to the `itemSearch` index.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import type * as Statement from "effect/sql/Statement"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import * as Span from "@beep/observability/Span"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemFacets } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemPage, itemFilterVariants } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { FilterOperator } from "@inventory/catalog-contract/Item/values/FilterOperator.value"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemFilterColumn } from "@inventory/catalog-contract/Item/values/ItemFilterColumn.value"
import { ItemFilterVariant } from "@inventory/catalog-contract/Item/values/ItemFilterVariant.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { ItemSortColumn } from "@inventory/catalog-contract/Item/values/ItemSortColumn.value"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { TypedNumberText } from "@inventory/catalog-contract/Item/values/TypedNumberText.value"
import type { WordMatch } from "@inventory/catalog-domain/Item/ItemSearch.rules"
import { phrase, plan, searchWords, wordsToCheck } from "@inventory/catalog-domain/Item/ItemSearch.rules"
import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
import { EditOutcome } from "@inventory/catalog-domain/Item/values/EditOutcome.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"

import { ItemRow, itemColumns, storedItem } from "./internal/itemRow.ts"

// The stored column behind each id the table may send. Typed as a field of a stored item, so a column that does not
// exist is a type error here rather than a query that fails, or matches nothing, at run time.
const filterColumns: { readonly [K in ItemFilterColumn]: keyof ItemRow } = {
  name: "name",
  sku: "sku",
  description: "description",
  category: "category",
  uom: "uom",
  isActive: "isActive",
  lotTracked: "lotTracked",
  quantityOnHand: "quantityOnHand",
  unitCost: "unitCost"
}

// `text` columns sort ignoring case, so "anchor" sits with "Anchor" and not after every capital letter.
const sortColumns: {
  readonly [K in ItemSortColumn]: { readonly column: keyof ItemRow; readonly text: boolean }
} = {
  name: { column: "name", text: true },
  sku: { column: "sku", text: true },
  category: { column: "category", text: true },
  uom: { column: "uom", text: true },
  unitCost: { column: "unitCost", text: false },
  quantityOnHand: { column: "quantityOnHand", text: false },
  reorderPoint: { column: "reorderPoint", text: false },
  firstReceivedOn: { column: "firstReceivedOn", text: false },
  createdAt: { column: "createdAt", text: false }
}

// With no order chosen the page is by code, as the full list is.
const bySku: ReadonlyArray<ItemSort> = [ItemSort.make({ id: "sku", desc: false })]
// What narrows the items: the search and the filters' group, either of which may be absent.
type Narrowed = {
  readonly search: O.Option<Statement.Fragment>
  readonly filters: O.Option<Statement.Fragment>
}

// A number typed into a filter, its spaces taken off by its schema.
const typedNumber = S.decodeUnknownOption(TypedNumberText)

/**
 * Dollars as typed into a unit cost filter ("12.50", "12", ".5", "$4"), or none, which drops the filter. The stored
 * cost is exact text; a filter and an order compare it as a number, which is enough to narrow and sort by.
 */
const dollarsOf = (text: string): O.Option<number> =>
  O.flatMap(typedNumber(text), (typed) => {
    const cleaned = Str.replace(/^\$/, "")(typed)
    return /^(?:\d{1,12}(?:\.\d{0,4})?|\.\d{1,4})$/.test(cleaned) ? O.some(Number(cleaned)) : O.none()
  })

/** A quantity as typed into a filter ("12", "2.5", ".5"), or none, which drops the filter. */
const quantityOf = (text: string): O.Option<number> =>
  O.flatMap(typedNumber(text), (cleaned) =>
    /^(?:\d{1,12}(?:\.\d*)?|\.\d+)$/.test(cleaned) ? O.some(Number(cleaned)) : O.none()
  )

// "Contains" as a LIKE pattern: the value's own %, _ and \ are escaped, so "50%" finds the text "50%" and not "50"
// followed by anything. SQLite's LIKE ignores case for ASCII letters only, so "bolt" finds "Bolt" but "é" does not
// find "É".
const containsPattern = (text: string): string => `%${Str.replace(/[\\%_]/g, "\\$&")(text)}%`

const StringList = S.String.pipe(S.Array, S.fromJsonString).annotate({
  description: "A list of values bound as one JSON parameter and read with json_each"
})
const PageCount = S.Array(S.Struct({ n: S.Int })).annotate({
  description: "COUNT(*) of the filtered items"
})
const Counts = S.Array(S.Struct({ value: S.String, n: S.Int })).annotate({
  description: "Each value in use and how many items have it"
})
const Totals = S.Array(
  S.Struct({
    total: S.Int,
    quantityMin: S.NullOr(S.Finite),
    quantityMax: S.NullOr(S.Finite),
    costMin: S.NullOr(S.Finite),
    costMax: S.NullOr(S.Finite)
  })
).annotate({ description: "How many items there are, and the lowest and highest quantity and price (cents)" })
class PageRequest extends S.Opaque<PageRequest, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, perPage: S.Int, offset: S.Int }).annotate({
    description: "Which organization's items, and which slice of them"
  })
) {}
class AsTypedRequest extends S.Opaque<AsTypedRequest, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, phrases: StringList }).annotate({
    description: "The search words long enough to be read as typos, each as one FTS5 string, as one JSON list"
  })
) {}
class AsTyped extends S.Opaque<AsTyped, { readonly brand: unique symbol }>()(
  S.Struct({ phrase: S.String, found: S.BooleanFromBit }).annotate({
    description: "Whether the organization's items hold this search word as typed"
  })
) {}

// The values an edit compares with what is stored.
export class EditRequest extends S.Opaque<EditRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    org: OrganizationId,
    actor: MemberId,
    name: S.String,
    id: S.String,
    activity: S.String,
    at: D1Instant,
    edit: ItemEdit
  }).annotate({ description: "One edit of one item, by whom, with the revision it was made on" })
) {}

export declare namespace EditRequest {
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly actor: MemberId.Encoded
    readonly name: string
    readonly id: string
    readonly activity: string
    readonly at: D1Instant.Encoded
    readonly edit: ItemEdit.Encoded
  }
}

/** `ItemStore` on D1: the page, the facets and the guarded edit, each statement as it was. */
export const ItemStoreD1 = Layer.effect(
  ItemStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const d1 = yield* D1
    const { batch } = d1
    const random = yield* SecureRandom.SecureRandom

    // The organization's condition first, then the search, then the filters' group in parentheses after AND,
    // whatever joins the filters.
    const scoped = (org: string, narrowed: Narrowed) =>
      sql.and([
        sql`organizationId = ${org}`,
        ...O.toArray(narrowed.search),
        ...O.match(narrowed.filters, { onNone: A.empty, onSome: (group) => [sql`(${group})`] })
      ])
    const pageRows = (narrowed: Narrowed, order: Statement.Fragment) =>
      D1.statement({
        Request: PageRequest,
        Result: S.Array(ItemRow),
        execute: (r) => sql`SELECT ${itemColumns(sql)}
          FROM item WHERE ${scoped(r.org, narrowed)} ORDER BY ${order} LIMIT ${r.perPage} OFFSET ${r.offset}`
      })
    const pageCount = (narrowed: Narrowed) =>
      D1.statement({
        Request: OrganizationId,
        Result: PageCount,
        execute: (org) => sql`SELECT COUNT(*) AS n FROM item WHERE ${scoped(org, narrowed)}`
      })

    // Which of the words long enough to be typos the organization's items hold as typed, read from the index.
    // MATCH takes each word as one FTS5 string from the JSON list, so a word is never query syntax.
    const asTyped = SqlSchema.findAll({
      Request: AsTypedRequest,
      Result: AsTyped,
      execute: (r) => sql`SELECT value AS phrase, EXISTS (SELECT 1 FROM itemSearch
          WHERE itemSearch MATCH value AND organizationId = ${r.org}) AS found
        FROM json_each(${r.phrases})`
    })

    // A word compared as text: one of its LIKE patterns in one of the columns. The patterns travel as one JSON
    // value, so a word with forty near spellings is still one of D1's hundred bound parameters.
    const anyLike: {
      (
        columns: ReadonlyArray<"name" | "sku" | "description">
      ): (patterns: ReadonlyArray<string>) => Effect.Effect<Statement.Fragment>
      (
        patterns: ReadonlyArray<string>,
        columns: ReadonlyArray<"name" | "sku" | "description">
      ): Effect.Effect<Statement.Fragment>
    } = dual(
      2,
      Effect.fn("Items.anyLike")(function* (
        patterns: ReadonlyArray<string>,
        columns: ReadonlyArray<"name" | "sku" | "description">
      ): Effect.fn.Return<Statement.Fragment, never> {
        const json = yield* S.encodeEffect(StringList)(patterns).pipe(Effect.orDie)
        const tests = A.map(columns, (column) => sql`${sql(column)} LIKE value ESCAPE '\\'`)
        return sql`EXISTS (SELECT 1 FROM json_each(${json}) WHERE ${sql.or(tests)})`
      })
    )
    // Items whose index row holds an FTS5 query, in this organization. The subquery is read once, not per item.
    const inIndex = (org: string, query: string) =>
      sql`rowid IN (SELECT rowid FROM itemSearch WHERE itemSearch MATCH ${query} AND organizationId = ${org})`
    const everywhere = ["name", "sku", "description"] as const

    // Every word must be found (word order does not matter); the indexed ones are one MATCH of all of them.
    const searchCondition: {
      (org: OrganizationId): (words: ReadonlyArray<WordMatch>) => Effect.Effect<O.Option<Statement.Fragment>>
      (words: ReadonlyArray<WordMatch>, org: OrganizationId): Effect.Effect<O.Option<Statement.Fragment>>
    } = dual(
      2,
      Effect.fn("Items.searchCondition")(function* (
        words: ReadonlyArray<WordMatch>,
        org: OrganizationId
      ): Effect.fn.Return<O.Option<Statement.Fragment>, never> {
        const indexed = A.flatMap(
          words,
          Match.valueTags({ Indexed: (word) => [word.phrase], Contains: () => [], Close: () => [] })
        )
        const asText = (word: { readonly patterns: ReadonlyArray<string> }) =>
          Effect.asSome(anyLike(word.patterns, everywhere))
        const texts = yield* Effect.forEach(
          words,
          Match.valueTags({ Indexed: () => Effect.succeedNone, Contains: asText, Close: asText }),
          { concurrency: 1 }
        )
        const all = [
          ...(A.isReadonlyArrayNonEmpty(indexed) ? [inIndex(org, A.join(indexed, " AND "))] : []),
          ...A.getSomes(texts)
        ]
        return A.isReadonlyArrayNonEmpty(all) ? O.some(sql.and(all)) : O.none<Statement.Fragment>()
      })
    )

    // How many of the words one column holds, for the order of a search: 1 for each word found in it.
    const hitsIn: {
      (options: {
        readonly org: OrganizationId
        readonly column: "name" | "sku"
      }): (words: ReadonlyArray<WordMatch>) => Effect.Effect<Statement.Fragment>
      (
        words: ReadonlyArray<WordMatch>,
        options: { readonly org: OrganizationId; readonly column: "name" | "sku" }
      ): Effect.Effect<Statement.Fragment>
    } = dual(
      2,
      Effect.fn("Items.hitsIn")(function* (
        words: ReadonlyArray<WordMatch>,
        options: { readonly org: OrganizationId; readonly column: "name" | "sku" }
      ): Effect.fn.Return<Statement.Fragment, never> {
        const { org, column } = options
        const asText = (word: { readonly patterns: ReadonlyArray<string> }) => anyLike(word.patterns, [column])
        const hits = yield* Effect.forEach(
          words,
          Match.valueTags({
            Indexed: (word) => Effect.succeed(inIndex(org, `${column} : ${word.phrase}`)),
            Contains: asText,
            Close: asText
          }),
          { concurrency: 1 }
        )
        return sql.join(" + ", true, "0")(hits)
      })
    )
    const countsOf = (column: "category" | "uom") =>
      D1.statement({
        Request: OrganizationId,
        Result: Counts,
        execute: (org) => sql`SELECT ${sql(column)} AS value, COUNT(*) AS n FROM item WHERE organizationId = ${org}
          GROUP BY ${sql(column)} ORDER BY ${sql(column)}`
      })
    // Active and lot tracked are stored as 1 and 0 and offered as "true" and "false", the words a filter sends back.
    const flagCountsOf = (column: "isActive" | "lotTracked") =>
      D1.statement({
        Request: OrganizationId,
        Result: Counts,
        execute: (org) => sql`SELECT CASE WHEN ${sql(column)} = 1 THEN 'true' ELSE 'false' END AS value, COUNT(*) AS n
          FROM item WHERE organizationId = ${org} GROUP BY ${sql(column)} ORDER BY ${sql(column)} DESC`
      })
    const totals = D1.statement({
      Request: OrganizationId,
      Result: Totals,
      execute: (org) => sql`SELECT COUNT(*) AS total, MIN(quantityOnHand) AS quantityMin,
          MAX(quantityOnHand) AS quantityMax, MIN(CAST(unitCost AS REAL)) AS costMin,
          MAX(CAST(unitCost AS REAL)) AS costMax
        FROM item WHERE organizationId = ${org}`
    })

    const emptyCondition = (column: Statement.Fragment, operator: FilterOperator) =>
      operator === "isEmpty"
        ? O.some(sql`(${column} IS NULL OR ${column} = '')`)
        : O.some(sql`(${column} IS NOT NULL AND ${column} <> '')`)

    // Name, SKU and description. "Is not" and "does not contain" include an item with no description: it does not contain the
    // text either.
    const textCondition = (
      column: Statement.Fragment,
      operator: FilterOperator,
      value: ItemFilter["value"]
    ): O.Option<Statement.Fragment> => {
      if (operator === "isEmpty" || operator === "isNotEmpty") return emptyCondition(column, operator)
      if (typeof value !== "string" || Str.isEmpty(value)) return O.none()
      return FilterOperator.matchOrElse(
        operator,
        {
          iLike: () => O.some(sql`(${column} LIKE ${containsPattern(value)} ESCAPE '\\')`),
          notILike: () => O.some(sql`(${column} IS NULL OR ${column} NOT LIKE ${containsPattern(value)} ESCAPE '\\')`),
          eq: () => O.some(sql`(${column} = ${value})`),
          ne: () => O.some(sql`(${column} IS NOT ${value})`)
        },
        () => O.none<Statement.Fragment>()
      )
    }

    const selectTextCondition = (
      column: Statement.Fragment,
      operator: "eq" | "ne",
      value: ItemFilter["value"]
    ): O.Option<Statement.Fragment> => {
      if (typeof value !== "string" || Str.isEmpty(value)) return O.none()
      return O.some(operator === "eq" ? sql`(${column} = ${value})` : sql`(${column} <> ${value})`)
    }

    const selectListCondition = (
      column: Statement.Fragment,
      operator: "inArray" | "notInArray",
      value: ItemFilter["value"]
    ): Effect.Effect<O.Option<Statement.Fragment>> => {
      if (typeof value === "string" || !A.isReadonlyArrayNonEmpty(value)) return Effect.succeedNone
      return S.encodeEffect(StringList)(value).pipe(
        Effect.orDie,
        Effect.map((json) =>
          O.some(
            operator === "inArray"
              ? sql`(${column} IN (SELECT value FROM json_each(${json})))`
              : sql`(${column} NOT IN (SELECT value FROM json_each(${json})))`
          )
        )
      )
    }

    // Category and unit. A list is one JSON parameter read with json_each, so fifty units are one bound value of
    // D1's hundred, however many filters there are.
    const selectCondition: {
      (
        filter: Pick<ItemFilter, "operator" | "value">
      ): (column: Statement.Fragment) => Effect.Effect<O.Option<Statement.Fragment>>
      (
        column: Statement.Fragment,
        filter: Pick<ItemFilter, "operator" | "value">
      ): Effect.Effect<O.Option<Statement.Fragment>>
    } = dual(
      2,
      Effect.fn("Items.selectCondition")(function* (
        column: Statement.Fragment,
        filter: Pick<ItemFilter, "operator" | "value">
      ): Effect.fn.Return<O.Option<Statement.Fragment>, never> {
        const { operator, value } = filter
        if (operator === "isEmpty" || operator === "isNotEmpty") return emptyCondition(column, operator)
        if (operator === "eq" || operator === "ne") return selectTextCondition(column, operator, value)
        if (operator !== "inArray" && operator !== "notInArray") return O.none()
        return yield* selectListCondition(column, operator, value)
      })
    )

    // Active and lot tracked: "true" or "false", compared with the stored 1 or 0. A value that is neither drops
    // the filter, and so does a list with none of the two in it; both in a list is every item.
    const flagCondition = (
      column: Statement.Fragment,
      operator: FilterOperator,
      value: ItemFilter["value"]
    ): O.Option<Statement.Fragment> => {
      const bit = (text: string): O.Option<number> =>
        text === "true" ? O.some(1) : text === "false" ? O.some(0) : O.none()
      if (operator === "eq" || operator === "ne") {
        if (typeof value !== "string") return O.none()
        return O.map(bit(value), (flag) =>
          operator === "eq" ? sql`(${column} = ${flag})` : sql`(${column} <> ${flag})`
        )
      }
      if (operator !== "inArray" && operator !== "notInArray") return O.none()
      if (typeof value === "string") return O.none()
      const flags = A.dedupe(A.getSomes(A.map(value, bit)))
      if (!A.isReadonlyArrayNonEmpty(flags)) return O.none()
      return O.some(
        operator === "inArray" ? sql`(${column} IN ${sql.in(flags)})` : sql`(${column} NOT IN ${sql.in(flags)})`
      )
    }

    // A number: the quantity as typed, the unit cost in dollars. "Is not" includes a
    // item with no price, as it does for text.
    const numberCondition = (
      column: Statement.Fragment,
      operator: FilterOperator,
      value: ItemFilter["value"],
      read: (text: string) => O.Option<number>
    ): O.Option<Statement.Fragment> => {
      if (operator === "isEmpty") return O.some(sql`(${column} IS NULL)`)
      if (operator === "isNotEmpty") return O.some(sql`(${column} IS NOT NULL)`)
      if (operator === "isBetween") {
        if (typeof value === "string" || value.length !== 2) return O.none()
        // An empty end is open. Both empty is no range at all, and an end that is not an amount spoils the range.
        const end = (text: string) =>
          O.flatMap(typedNumber(text), (typed) =>
            Str.isEmpty(typed) ? O.some(O.none<number>()) : O.map(read(typed), O.some)
          )
        const ends = O.flatMap(O.all([A.get(value, 0), A.get(value, 1)]), ([low, high]) => O.all([end(low), end(high)]))
        return O.flatMap(ends, ([from, to]) => {
          const clauses = [
            ...O.match(from, { onNone: A.empty, onSome: (cents) => [sql`${column} >= ${cents}`] }),
            ...O.match(to, { onNone: A.empty, onSome: (cents) => [sql`${column} <= ${cents}`] })
          ]
          return A.isReadonlyArrayNonEmpty(clauses) ? O.some(sql`(${sql.and(clauses)})`) : O.none()
        })
      }
      if (typeof value !== "string") return O.none()
      return O.flatMap(read(value), (cents) =>
        FilterOperator.matchOrElse(
          operator,
          {
            eq: () => O.some(sql`(${column} = ${cents})`),
            ne: () => O.some(sql`(${column} IS NOT ${cents})`),
            lt: () => O.some(sql`(${column} < ${cents})`),
            lte: () => O.some(sql`(${column} <= ${cents})`),
            gt: () => O.some(sql`(${column} > ${cents})`),
            gte: () => O.some(sql`(${column} >= ${cents})`)
          },
          () => O.none<Statement.Fragment>()
        )
      )
    }

    // A filter is read by its column's variant, never by the variant the request claims for it.
    const condition = Effect.fn("Items.condition")(function* (
      filter: ItemFilter
    ): Effect.fn.Return<O.Option<Statement.Fragment>, never> {
      const stored = sql(filterColumns[filter.id])
      // The cost is exact text in the table and a number in a comparison.
      const column = filter.id === "unitCost" ? sql`CAST(${stored} AS REAL)` : sql`${stored}`
      return yield* ItemFilterVariant.match(itemFilterVariants[filter.id], {
        text: () => Effect.succeed(textCondition(column, filter.operator, filter.value)),
        select: () =>
          filter.id === "isActive" || filter.id === "lotTracked"
            ? Effect.succeed(flagCondition(column, filter.operator, filter.value))
            : selectCondition(column, filter),
        number: () =>
          Effect.succeed(
            numberCondition(column, filter.operator, filter.value, filter.id === "unitCost" ? dollarsOf : quantityOf)
          )
      })
    })

    const orderBy = (entry: ItemSort) => {
      const { column, text } = sortColumns[entry.id]
      const collate = sql.literal(text ? " COLLATE NOCASE" : "")
      const direction = sql.literal(entry.desc ? "DESC" : "ASC")
      // An item with no reorder point or date has nothing to be ordered by, so it goes after the ones that have
      // one whichever way they run. The cost is exact text, ordered as the number it says.
      return entry.id === "unitCost"
        ? sql`CAST(${sql(column)} AS REAL) ${direction}`
        : entry.id === "reorderPoint" || entry.id === "firstReceivedOn"
          ? sql`(${sql(column)} IS NULL) ASC, ${sql(column)} ${direction}`
          : sql`${sql(column)}${collate} ${direction}`
    }

    // How each search word is compared: a word long enough to be a typo is first looked up as typed, and read
    // with one letter different only when no item of the organization holds it.
    const searchPlan: {
      (
        organizationId: OrganizationId
      ): (search: string) => Effect.Effect<ReadonlyArray<WordMatch>, S.SchemaError | SqlError.SqlError>
      (
        search: string,
        organizationId: OrganizationId
      ): Effect.Effect<ReadonlyArray<WordMatch>, S.SchemaError | SqlError.SqlError>
    } = dual(
      2,
      Effect.fn("Items.searchPlan")(function* (
        search: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<WordMatch>, S.SchemaError | SqlError.SqlError> {
        const words = searchWords(search)
        const checks = wordsToCheck(words)
        // The counts only: a word a person typed is theirs, and stays out of the spans and the logs.
        yield* Span.note({ "items.search.words": words.length })
        if (!A.isReadonlyArrayNonEmpty(checks)) return plan({ words, found: [] })
        const answers = yield* asTyped(
          AsTypedRequest.make({ org: organizationId, phrases: A.map(checks, phrase) }, { disableChecks: true })
        )
        const found = A.filter(checks, (word) =>
          A.some(answers, (answer) => answer.found && answer.phrase === phrase(word))
        )
        const close = checks.length - found.length
        yield* Span.note({ "items.search.close": close })
        if (close > 0)
          yield* Effect.logDebug(`Search: ${close} of ${checks.length} words read with one letter different`)
        return plan({ words, found })
      })
    )

    // What the span says: how many filters and sorts, which page of what size, and what came back. Never a filter's
    // value or a search word.
    const pageSpan = <E, R>(effect: Effect.Effect<ItemPage, E, R>, query: ItemQuery) =>
      effect.pipe(
        Effect.orDie,
        Span.before({
          "items.filters": query.filters.length,
          "items.sorts": query.sorting.length,
          "items.page": query.page,
          "items.per_page": query.perPage
        }),
        Span.after((found) => ({ "items.total": found.total, "db.response.returned_rows": found.data.length })),
        Span.outcome()
      )

    const page: ItemStoreShape["page"] = dual(
      2,
      Effect.fn("Items.page")(function* (
        self: ItemQuery,
        organizationId: OrganizationId
      ): Effect.fn.Return<ItemPage, S.SchemaError | SqlError.SqlError | D1Error> {
        const read = yield* Effect.forEach(self.filters, condition, { concurrency: 1 })
        const conditions = A.getSomes(read)
        const filters = A.isReadonlyArrayNonEmpty(conditions)
          ? O.some(self.joinOperator === "and" ? sql.and(conditions) : sql.or(conditions))
          : O.none<Statement.Fragment>()
        const words = yield* searchPlan(self.search, organizationId)
        const search = yield* searchCondition(words, organizationId)
        const narrowed: Narrowed = { search, filters }
        // A person's chosen order wins. With none, a search puts its best matches first; otherwise by SKU.
        const ranked =
          A.isReadonlyArrayNonEmpty(self.sorting) || O.isNone(search)
            ? []
            : [
                sql`${yield* hitsIn(words, { org: organizationId, column: "name" })} DESC`,
                sql`${yield* hitsIn(words, { org: organizationId, column: "sku" })} DESC`
              ]
        const sorting = A.isReadonlyArrayNonEmpty(self.sorting) ? self.sorting : bySku
        // The id last, so items that tie on every chosen column keep one order and no page repeats or skips one. It
        // runs the way the last column does, so code Z to A is the index `record_org_code` read backwards, not a sort.
        const tieBreak = A.last(sorting).pipe(O.exists((entry) => entry.desc)) ? sql`id DESC` : sql`id ASC`
        const order = sql.csv([...ranked, ...A.map(sorting, orderBy), tieBreak])
        const offset = (self.page - 1) * self.perPage
        // One batch, so the page and the count describe the same moment.
        const [data, count] = yield* batch([
          pageRows(
            narrowed,
            order
          )(PageRequest.make({ org: organizationId, perPage: self.perPage, offset }, { disableChecks: true })),
          pageCount(narrowed)(organizationId)
        ])
        const total = yield* O.match(A.head(count), {
          onNone: () => Effect.die(Invariant.make({ message: "item count returned no row" })),
          onSome: (row) => Effect.succeed(row.n)
        })
        return ItemPage.make(
          { data: A.map(data, storedItem), total, pageCount: Math.ceil(total / self.perPage) },
          { disableChecks: true }
        )
      }, pageSpan)
    )

    const facets: ItemStoreShape["facets"] = Effect.fn("Items.facets")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ItemFacets, D1Error> {
      const [category, uom, isActive, lotTracked, summaries] = yield* batch([
        countsOf("category")(organizationId),
        countsOf("uom")(organizationId),
        flagCountsOf("isActive")(organizationId),
        flagCountsOf("lotTracked")(organizationId),
        totals(organizationId)
      ])
      // An aggregate without GROUP BY always answers one row.
      const answered = A.head(summaries)
      if (O.isNone(answered)) return yield* Effect.die(Invariant.make({ message: "the totals answered no row" }))
      const summary = answered.value
      return {
        total: summary.total,
        category: A.map(category, (row) => ({ value: row.value, count: row.n })),
        uom: A.map(uom, (row) => ({ value: row.value, count: row.n })),
        isActive: A.map(isActive, (row) => ({ value: row.value, count: row.n })),
        lotTracked: A.map(lotTracked, (row) => ({ value: row.value, count: row.n })),
        quantityOnHand: { min: O.fromNullOr(summary.quantityMin), max: O.fromNullOr(summary.quantityMax) },
        unitCost: { min: O.fromNullOr(summary.costMin), max: O.fromNullOr(summary.costMax) }
      }
    }, Effect.orDie)

    const findItem = SqlSchema.findOneOption({
      Request: S.Struct({ org: OrganizationId, id: S.String }),
      Result: ItemRow,
      execute: ({ org, id }) => sql`SELECT ${itemColumns(sql)} FROM item WHERE organizationId = ${org} AND id = ${id}`
    })
    // Use the same bound values when comparing the edited columns and when writing them.
    const editColumns = (edit: ItemEdit.Encoded) =>
      R.toEntries({
        name: edit.name,
        description: edit.description,
        category: edit.category,
        uom: edit.uom,
        unitCost: edit.unitCost,
        quantityOnHand: edit.quantityOnHand,
        reorderPoint: edit.reorderPoint,
        isActive: Stocking.guards.active(edit.stocking) ? 1 : 0,
        lotTracked: edit.lotTracked ? 1 : 0,
        firstReceivedOn: edit.firstReceivedOn,
        discontinuedOn: Stocking.guards.discontinued(edit.stocking) ? edit.stocking.on : null
      } satisfies Partial<Record<keyof ItemRow, string | number | null>>)
    // True while the item is at the revision the edit was made on and holds something other than the edit says.
    const editable = (r: EditRequest.Encoded) => sql`EXISTS (SELECT 1 FROM item
      WHERE organizationId = ${r.org} AND id = ${r.id} AND revision = ${r.edit.revision}
        AND ${sql.or(A.map(editColumns(r.edit), ([column, value]) => sql`${sql(column)} IS NOT ${value}`))})`
    // The audit line first, while the condition can still be true, then the change under the same condition.
    const editedLine = D1.statement({
      Request: EditRequest,
      Result: NoRows,
      execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Edited an item', sku || ' ' || ${r.edit.name},
          ${r.at}
        FROM item WHERE organizationId = ${r.org} AND id = ${r.id} AND ${editable(r)}`
    })
    const editItem = D1.statement({
      Request: EditRequest,
      Result: S.Array(ItemRow),
      execute: (r) => sql`UPDATE item SET
          ${sql.join(", ", false)(A.map(editColumns(r.edit), ([column, value]) => sql`${sql(column)} = ${value}`))},
          revision = revision + 1, updatedById = ${r.actor}, updatedBy = ${r.name}, updatedAt = ${r.at}
        WHERE organizationId = ${r.org} AND id = ${r.id} AND ${editable(r)}
        RETURNING ${itemColumns(sql)}`
    })
    const editHandler: {
      (options: { readonly actor: Member; readonly change: ItemEdit }): (self: string) => Effect.Effect<EditOutcome>
      (self: string, options: { readonly actor: Member; readonly change: ItemEdit }): Effect.Effect<EditOutcome>
    } = dual(
      2,
      Effect.fn("Items.edit")(function* (
        self: string,
        options: { readonly actor: Member; readonly change: ItemEdit }
      ): Effect.fn.Return<EditOutcome, S.SchemaError | SqlError.SqlError | D1Error> {
        const { actor, change } = options
        const at = yield* DateTime.now
        const activity = yield* random.uuidV4()
        const request = EditRequest.make(
          { org: actor.organizationId, actor: actor.id, name: actor.name, id: self, activity, at, edit: change },
          { disableChecks: true }
        )
        const [, edited] = yield* batch([editedLine(request), editItem(request)])
        const written = A.head(edited)
        if (O.isSome(written)) return EditOutcome.cases.Edited.make({ item: storedItem(written.value) })
        // Nothing was written: the item is gone, already says what the edit says, or was changed by someone else.
        const now = yield* findItem({ org: actor.organizationId, id: self })
        if (O.isNone(now)) return EditOutcome.cases.Missing.make({})
        const stored = storedItem(now.value)
        return sameAsEdit(stored, change)
          ? EditOutcome.cases.Same.make({ item: stored })
          : EditOutcome.cases.Changed.make({ item: stored })
      }, Effect.orDie)
    )

    const edit: ItemStoreShape["edit"] = dual(3, (self: string, actor: Member, change: ItemEdit) =>
      editHandler(self, { actor, change })
    )
    return ItemStore.of({ page, facets, edit })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))
