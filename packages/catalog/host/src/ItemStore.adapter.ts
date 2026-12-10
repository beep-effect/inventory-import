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
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, asc, desc, eq, exists, inArray, notInArray, or, sql } from "drizzle-orm"
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"
import * as Span from "@beep/observability/Span"
import { withStatics } from "@beep/schema/SchemaUtils"

import { activity } from "@inventory/access-host/Activity.table"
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
import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { TypedNumberText } from "@inventory/catalog-contract/Item/values/TypedNumberText.value"
import { categoryFromWord } from "@inventory/catalog-contract/values/Category.value"
import { WordMatch } from "@inventory/catalog-domain/Item/ItemSearch.rules"
import { phrase, plan, searchWords, wordsToCheck } from "@inventory/catalog-domain/Item/ItemSearch.rules"
import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
import { EditOutcome } from "@inventory/catalog-domain/Item/values/EditOutcome.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant, ownValue } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { item } from "./Item.table.ts"
import { actingOperatorName, activityColumns } from "./internal/auditLine.ts"
import { $I } from "./internal/identity.ts"
import { StoredItemFromRow } from "./internal/itemRow.ts"
import { itemSelection } from "./internal/itemSelection.ts"
import { stockingColumns, stockingToColumns } from "./internal/stockingColumns.ts"
import type { StorageFailure } from "./internal/storage.ts"
import { storageRefused } from "./internal/storage.ts"

// The stored column behind each id the table may send. Typed as a field of a stored item, so a column that does not
// exist is a type error here rather than a query that fails, or matches nothing, at run time.
const filterColumns: { readonly [K in ItemFilterColumn]: AnySQLiteColumn } = {
  name: item.name,
  sku: item.sku,
  description: item.description,
  category: item.category,
  uom: item.uom,
  isActive: item.isActive,
  lotTracked: item.lotTracked,
  quantityOnHand: item.quantityOnHand,
  unitCost: item.unitCost
}

// `text` columns sort ignoring case, so "anchor" sits with "Anchor" and not after every capital letter.
// How a column is ordered: as text whatever its case, as the number its exact text says (the cost), with the items
// that have no value after the others whichever way it runs, or as it is stored.
type SortKind = Data.TaggedEnum<{
  readonly Text: {}
  readonly Cost: {}
  readonly EmptyLast: {}
  readonly Stored: {}
}>
const SortKind = Data.taggedEnum<SortKind>()

const sortColumns: {
  readonly [K in ItemSortColumn]: { readonly column: AnySQLiteColumn; readonly kind: SortKind }
} = {
  name: { column: item.name, kind: SortKind.Text() },
  sku: { column: item.sku, kind: SortKind.Text() },
  category: { column: item.category, kind: SortKind.Text() },
  uom: { column: item.uom, kind: SortKind.Text() },
  unitCost: { column: item.unitCost, kind: SortKind.Cost() },
  quantityOnHand: { column: item.quantityOnHand, kind: SortKind.Stored() },
  reorderPoint: { column: item.reorderPoint, kind: SortKind.EmptyLast() },
  firstReceivedOn: { column: item.firstReceivedOn, kind: SortKind.EmptyLast() },
  createdAt: { column: item.createdAt, kind: SortKind.Stored() }
}

// With no order chosen the page is by code, as the full list is.
const bySku: ReadonlyArray<ItemSort> = [ItemSort.make({ id: "sku", desc: false })]
// What narrows the items: the search and the filters' group, either of which may be absent.
type Narrowed = {
  readonly search: O.Option<SQL>
  readonly filters: O.Option<SQL>
}

// The SQL comparison uses a number, even though the stored cost remains exact text.
const CostAmount = S.String.pipe(
  S.decodeTo(
    S.String.check(S.isPattern(/^(?:\d{1,12}(?:\.\d{0,4})?|\.\d{1,4})$/)),
    SchemaTransformation.transform({
      decode: Str.replace(/^\$/, ""),
      encode: (text) => text
    })
  ),
  S.decodeTo(S.FiniteFromString)
).annotate({ description: "A dollar amount with up to four decimal places" })
const QuantityAmount = S.String.check(S.isPattern(/^(?:\d{1,12}(?:\.\d*)?|\.\d+)$/))
  .pipe(S.decodeTo(S.FiniteFromString))
  .annotate({ description: "A quantity with up to twelve whole digits" })

const numericFilter = (amount: S.Codec<number, string>) => {
  const endpoint = TypedNumberText.pipe(
    S.decodeTo(
      S.Union([
        S.Literal("").pipe(
          S.decodeTo(S.Option(S.Finite), {
            decode: SchemaGetter.transform(() => O.none()),
            encode: SchemaGetter.forbiddenEncoding
          })
        ),
        amount.pipe(
          S.decodeTo(S.Option(S.Finite), {
            decode: SchemaGetter.transform(O.some),
            encode: SchemaGetter.forbiddenEncoding
          })
        )
      ])
    )
  )
  return {
    amount: S.decodeOption(TypedNumberText.pipe(S.decodeTo(amount))),
    range: S.decodeOption(S.Tuple([endpoint, endpoint]))
  }
}
const costFilter = numericFilter(CostAmount)
const quantityFilter = numericFilter(QuantityAmount)

const operandWith =
  <Value extends S.Constraint>(value: Value) =>
  <const Operator extends FilterOperator>(operator: Operator) =>
    S.Struct({ operator: S.tag(operator), value })

const operators = FilterOperator.Enum
const scalarOperand = operandWith(S.NonEmptyString)
const listOperand = operandWith(S.NonEmptyArray(S.String))
const rangeOperand = operandWith(S.Tuple([S.String, S.String]))
const FilterOperand = S.Union([
  S.Struct({ operator: S.tag(operators.isEmpty) }),
  S.Struct({ operator: S.tag(operators.isNotEmpty) }),
  scalarOperand(operators.iLike),
  scalarOperand(operators.notILike),
  scalarOperand(operators.eq),
  scalarOperand(operators.ne),
  scalarOperand(operators.lt),
  scalarOperand(operators.lte),
  scalarOperand(operators.gt),
  scalarOperand(operators.gte),
  listOperand(operators.inArray),
  listOperand(operators.notInArray),
  rangeOperand(operators.isBetween)
]).pipe(
  S.annotate({ description: "An operator paired with the operand shape it needs" }),
  S.toTaggedUnion("operator"),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
type FilterOperand = typeof FilterOperand.Type
const emptyOperand = FilterOperand.isAnyOf(["isEmpty", "isNotEmpty"])
const equalOperand = FilterOperand.isAnyOf(["eq", "ne"])
const arrayOperand = FilterOperand.isAnyOf(["inArray", "notInArray"])
const FlagOperand = S.Union([
  // literal-case: the data table's URL filters send the boolean text "true"
  S.Literal("true").transform(1),
  // literal-case: the data table's URL filters send the boolean text "false"
  S.Literal("false").transform(0)
]).pipe(
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

const StringList = S.String.pipe(S.Array, S.fromJsonString)
  .annotate({
    description: "A list of values bound as one JSON parameter and read with json_each"
  })
  .pipe(
    withStatics((schema) => ({
      encodeEffect: S.encodeEffect(schema)
    }))
  )
const PageCount = S.Array(S.Struct({ n: S.Int })).annotate({
  description: "COUNT(*) of the filtered items"
})
const Counts = S.Array(S.Struct({ value: S.String, count: S.Int })).annotate({
  description: "Each value in use and how many items have it"
})
class TotalsColumns extends S.Opaque<TotalsColumns, { readonly brand: unique symbol }>()(
  S.Struct({
    total: S.Int,
    quantityMin: S.OptionFromNullOr(S.Finite),
    quantityMax: S.OptionFromNullOr(S.Finite),
    costMin: S.OptionFromNullOr(S.Finite),
    costMax: S.OptionFromNullOr(S.Finite)
  }).pipe(
    $I.annotate("TotalsColumns", {
      description: "The totals row: how many items, and each range's lowest and highest as two columns"
    })
  )
) {}
class Range extends S.Opaque<Range, { readonly brand: unique symbol }>()(
  S.Struct({ min: S.Option(S.Finite), max: S.Option(S.Finite) }).pipe(
    $I.annotate("Range", {
      description: "The lowest and highest of a number the items hold, none when no item holds one"
    })
  )
) {}
// The totals row read as the facets' summary: the count, and each range as its lowest and highest.
const Totals = S.Array(
  TotalsColumns.pipe(
    S.decodeTo(
      S.Struct({ total: S.Int, quantityOnHand: Range, unitCost: Range }),
      SchemaTransformation.transform({
        decode: ({ total, quantityMin, quantityMax, costMin, costMax }) => ({
          total,
          quantityOnHand: { min: quantityMin, max: quantityMax },
          unitCost: { min: costMin, max: costMax }
        }),
        encode: ({ total, quantityOnHand, unitCost }) =>
          TotalsColumns.make({
            total,
            quantityMin: quantityOnHand.min,
            quantityMax: quantityOnHand.max,
            costMin: unitCost.min,
            costMax: unitCost.max
          })
      })
    )
  )
).annotate({ description: "How many items there are, and the lowest and highest quantity and price (cents)" })
class PageRequest extends S.Opaque<PageRequest, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, perPage: S.Int, offset: S.Int }).pipe(
    $I.annotate("PageRequest", {
      description: "Which organization's items, and which slice of them"
    })
  )
) {}
class AsTypedRequest extends S.Opaque<AsTypedRequest, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, phrases: StringList }).pipe(
    $I.annotate("AsTypedRequest", {
      description: "The search words long enough to be read as typos, each as one FTS5 string, as one JSON list"
    })
  )
) {}
class AsTyped extends S.Opaque<AsTyped, { readonly brand: unique symbol }>()(
  S.Struct({ phrase: S.String, found: S.BooleanFromBit }).pipe(
    $I.annotate("AsTyped", {
      description: "Whether the organization's items hold this search word as typed"
    })
  )
) {}

const { revision: editRevision, stocking: _stocking, lotTracked: _lotTracked, ...editFields } = ItemEdit.fields
class EditColumns extends S.Opaque<EditColumns, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: editRevision,
    columns: S.Struct({
      ...editFields,
      ...stockingColumns,
      lotTracked: S.BooleanFromBit
    })
  }).pipe($I.annotate("EditColumns", { description: "Editable item columns and the revision their write must match" }))
) {}

const itemEditProjection = EditColumns.pipe(
  S.decodeTo(
    S.toType(ItemEdit),
    SchemaTransformation.transform({
      decode: ({ revision, columns: { isActive, discontinuedOn, ...columns } }) =>
        ItemEdit.make({ ...columns, revision, stocking: stockingOf({ isActive, discontinuedOn }) }),
      encode: ({ revision, stocking, ...columns }) =>
        EditColumns.make({
          revision,
          columns: { ...columns, ...stockingToColumns(stocking) }
        })
    })
  )
)

// A request to edit one item, including who made the edit, when, and which revision it was based on.
/**
 * One edit of one item, by whom, with the revision it was made on
 *
 * @category models
 */
export class EditRequest extends S.Opaque<EditRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    org: OrganizationId,
    actor: MemberId,
    name: S.String,
    id: S.String,
    activity: S.String,
    at: D1Instant,
    operator: S.OptionFromNullOr(S.String),
    edit: itemEditProjection
  }).pipe(
    $I.annotate("EditRequest", { description: "One edit of one item, by whom, with the revision it was made on" })
  )
) {}

export declare namespace EditRequest {
  /**
   * The organization, actor and item revision bound when saving an edit.
   *
   * @category models
   */
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly actor: MemberId.Encoded
    readonly name: string
    readonly id: string
    readonly activity: string
    readonly at: D1Instant.Encoded
    readonly operator: string | null
    readonly edit: {
      readonly revision: ItemEdit.Encoded["revision"]
      readonly columns: {
        readonly name: ItemEdit.Encoded["name"]
        readonly description: ItemEdit.Encoded["description"]
        readonly category: ItemEdit.Encoded["category"]
        readonly uom: ItemEdit.Encoded["uom"]
        readonly unitCost: ItemEdit.Encoded["unitCost"]
        readonly quantityOnHand: ItemEdit.Encoded["quantityOnHand"]
        readonly reorderPoint: ItemEdit.Encoded["reorderPoint"]
        readonly firstReceivedOn: ItemEdit.Encoded["firstReceivedOn"]
        readonly aisleLabel: ItemEdit.Encoded["aisleLabel"]
        readonly isActive: 0 | 1
        readonly lotTracked: 0 | 1
        readonly discontinuedOn: string | null
      }
    }
  }
}

// Every condition in parentheses, joined by one word, so no condition's own AND or OR reaches past it.
const joined: {
  (word: "AND" | "OR"): (conditions: A.NonEmptyReadonlyArray<SQL>) => SQL
  (conditions: A.NonEmptyReadonlyArray<SQL>, word: "AND" | "OR"): SQL
} = dual(2, (conditions: A.NonEmptyReadonlyArray<SQL>, word: "AND" | "OR"): SQL =>
  sql.join(
    A.map(conditions, (condition) => sql`(${condition})`),
    sql.raw(` ${word} `)
  )
)

/**
 * `ItemStore` on D1: the page, the facets and the guarded edit, built with Drizzle.
 *
 * @category layers
 */
export const ItemStoreD1 = Layer.effect(
  ItemStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const drizzle = yield* Drizzle
    const d1 = yield* D1
    const { batch } = d1
    const random = yield* SecureRandom.SecureRandom

    // The organization's condition first, then the search, then the filters' group in parentheses after AND,
    // whatever joins the filters.
    const scoped: {
      (narrowed: Narrowed): (org: string) => SQL
      (org: string, narrowed: Narrowed): SQL
    } = dual(2, (org: string, narrowed: Narrowed): SQL =>
      joined([eq(item.organizationId, org), ...O.toArray(narrowed.search), ...O.toArray(narrowed.filters)], "AND")
    )
    // A page's statements are built for its own conditions and order, so each is resolved where the page is read,
    // on the store's own Drizzle.
    const pageRows = (options: { readonly narrowed: Narrowed; readonly order: ReadonlyArray<SQL> }) =>
      Drizzle.statement({
        Request: PageRequest,
        Result: S.Array(StoredItemFromRow),
        build: ({ request: r, db }) =>
          db
            .select(itemSelection)
            .from(item)
            .where(scoped(r.org, options.narrowed))
            .orderBy(...options.order)
            .limit(r.perPage)
            .offset(r.offset)
      }).pipe(Effect.provideService(Drizzle, drizzle))
    const pageCount = (narrowed: Narrowed) =>
      Drizzle.statement({
        Request: OrganizationId,
        Result: PageCount,
        build: ({ request: org, db }) =>
          db
            .select({ n: sql<number>`COUNT(*)`.as("n") })
            .from(item)
            .where(scoped(org, narrowed))
      }).pipe(Effect.provideService(Drizzle, drizzle))

    // Which of the words long enough to be typos the organization's items hold as typed, read from the index.
    // MATCH takes each word as one FTS5 string from the JSON list, so a word is never query syntax.
    const asTyped = SqlSchema.findAll({
      Request: AsTypedRequest,
      Result: AsTyped,
      execute: (r) =>
        query((db) =>
          db
            .select({
              phrase: sql<string>`value`.as("phrase"),
              found: sql<number>`EXISTS (SELECT 1 FROM itemSearch
                WHERE itemSearch MATCH value AND organizationId = ${r.org})`.as("found")
            })
            .from(sql`json_each(${r.phrases})`)
        )
    })

    // A word compared as text: one of its LIKE patterns in one of the columns. The patterns travel as one JSON
    // value, so a word with forty near spellings is still one of D1's hundred bound parameters.
    const anyLike: {
      (
        // literal-case: names of searchable D1 columns
        columns: A.NonEmptyReadonlyArray<"name" | "sku" | "description">
      ): (patterns: ReadonlyArray<string>) => Effect.Effect<SQL>
      (
        patterns: ReadonlyArray<string>,
        // literal-case: names of searchable D1 columns
        columns: A.NonEmptyReadonlyArray<"name" | "sku" | "description">
      ): Effect.Effect<SQL>
    } = dual(
      2,
      Effect.fn("Items.anyLike")(function* (
        patterns: ReadonlyArray<string>,
        // literal-case: names of searchable D1 columns
        columns: A.NonEmptyReadonlyArray<"name" | "sku" | "description">
      ): Effect.fn.Return<SQL, never> {
        const json = yield* StringList.encodeEffect(patterns).pipe(
          ownValue("Items.anyLike: the search patterns did not encode as a JSON list")
        )
        const tests = A.map(columns, (column) => sql`${item[column]} LIKE value ESCAPE '\\'`)
        return sql`EXISTS (SELECT 1 FROM json_each(${json}) WHERE ${joined(tests, "OR")})`
      })
    )
    // Items whose index row holds an FTS5 query, in this organization. The subquery is read once, not per item.
    const inIndex: {
      (query: string): (org: string) => SQL
      (org: string, query: string): SQL
    } = dual(
      2,
      (org: string, query: string): SQL =>
        sql`${item}.rowid IN (SELECT rowid FROM itemSearch WHERE itemSearch MATCH ${query} AND organizationId = ${org})`
    )
    // literal-case: names of searchable D1 columns
    const everywhere = ["name", "sku", "description"] as const

    // Every word must be found (word order does not matter); the indexed ones are one MATCH of all of them.
    const searchCondition: {
      (org: OrganizationId): (words: ReadonlyArray<WordMatch>) => Effect.Effect<O.Option<SQL>>
      (words: ReadonlyArray<WordMatch>, org: OrganizationId): Effect.Effect<O.Option<SQL>>
    } = dual(
      2,
      Effect.fn("Items.searchCondition")(function* (
        words: ReadonlyArray<WordMatch>,
        org: OrganizationId
      ): Effect.fn.Return<O.Option<SQL>, never> {
        const indexed = A.flatMap(
          words,
          WordMatch.match({ Indexed: (word) => [word.phrase], Contains: () => [], Close: () => [] })
        )
        const asText = (word: { readonly patterns: ReadonlyArray<string> }) =>
          Effect.asSome(anyLike(word.patterns, everywhere))
        const texts = yield* Effect.forEach(
          words,
          WordMatch.match({ Indexed: () => Effect.succeedNone, Contains: asText, Close: asText }),
          { concurrency: 1 }
        )
        const all = [
          ...(A.isReadonlyArrayNonEmpty(indexed) ? [inIndex(org, A.join(indexed, " AND "))] : []),
          ...A.getSomes(texts)
        ]
        return A.isReadonlyArrayNonEmpty(all) ? O.some(joined(all, "AND")) : O.none<SQL>()
      })
    )

    // How many of the words one column holds, for the order of a search: 1 for each word found in it.
    const hitsIn: {
      (options: {
        readonly org: OrganizationId
        // literal-case: names of D1 columns used to rank search results
        readonly column: "name" | "sku"
      }): (words: ReadonlyArray<WordMatch>) => Effect.Effect<SQL>
      (
        words: ReadonlyArray<WordMatch>,
        // literal-case: names of D1 columns used to rank search results
        options: { readonly org: OrganizationId; readonly column: "name" | "sku" }
      ): Effect.Effect<SQL>
    } = dual(
      2,
      Effect.fn("Items.hitsIn")(function* (
        words: ReadonlyArray<WordMatch>,
        // literal-case: names of D1 columns used to rank search results
        options: { readonly org: OrganizationId; readonly column: "name" | "sku" }
      ): Effect.fn.Return<SQL, never> {
        const { org, column } = options
        const asText = (word: { readonly patterns: ReadonlyArray<string> }) => anyLike(word.patterns, [column])
        const hits = yield* Effect.forEach(
          words,
          WordMatch.match({
            Indexed: (word) => Effect.succeed(inIndex(org, `${column} : ${word.phrase}`)),
            Contains: asText,
            Close: asText
          }),
          { concurrency: 1 }
        )
        return A.isReadonlyArrayNonEmpty(hits)
          ? sql`(${sql.join(
              A.map(hits, (hit) => sql`(${hit})`),
              sql.raw(" + ")
            )})`
          : sql`0`
      })
    )
    // The organization's items counted by the value of one column, a row for each value.
    const countedBy = ({
      db,
      column,
      org
    }: {
      readonly db: DrizzleBuilders
      // literal-case: names of the D1 columns whose options are counted
      readonly column: "category" | "uom" | "isActive" | "lotTracked"
      readonly org: string
    }) =>
      db
        .select({ value: sql`${item[column]}`.as("value"), count: sql<number>`COUNT(*)`.as("count") })
        .from(item)
        .where(eq(item.organizationId, org))
        .groupBy(item[column])
    // literal-case: names of the D1 columns whose options are counted
    const countsOf = (column: "category" | "uom") =>
      Drizzle.statement({
        Request: OrganizationId,
        Result: Counts,
        build: ({ request: org, db }) => countedBy({ db, column, org }).orderBy(item[column])
      })
    // Active and lot tracked are stored as 1 and 0 and offered as "true" and "false", the words a filter sends back.
    // literal-case: names of the D1 flag columns whose options are counted
    const flagCountsOf = (column: "isActive" | "lotTracked") =>
      Drizzle.statement({
        Request: OrganizationId,
        Result: S.Array(S.Struct({ ...Counts.value.fields, value: S.flip(FlagOperand) })),
        build: ({ request: org, db }) => countedBy({ db, column, org }).orderBy(desc(item[column]))
      })
    const categoryCounts = yield* countsOf("category")
    const uomCounts = yield* countsOf("uom")
    const activeCounts = yield* flagCountsOf("isActive")
    const lotCounts = yield* flagCountsOf("lotTracked")
    const totals = yield* Drizzle.statement({
      Request: OrganizationId,
      Result: Totals,
      build: ({ request: org, db }) =>
        db
          .select({
            total: sql<number>`COUNT(*)`.as("total"),
            quantityMin: sql<number>`MIN(${item.quantityOnHand})`.as("quantityMin"),
            quantityMax: sql<number>`MAX(${item.quantityOnHand})`.as("quantityMax"),
            costMin: sql<number>`MIN(CAST(${item.unitCost} AS REAL))`.as("costMin"),
            costMax: sql<number>`MAX(CAST(${item.unitCost} AS REAL))`.as("costMax")
          })
          .from(item)
          .where(eq(item.organizationId, org))
    })

    const emptyCondition: {
      (operator: FilterOperator): (column: SQL) => O.Option<SQL>
      (column: SQL, operator: FilterOperator): O.Option<SQL>
    } = dual(2, (column: SQL, operator: FilterOperator): O.Option<SQL> =>
      FilterOperator.is.isEmpty(operator)
        ? O.some(sql`(${column} IS NULL OR ${column} = '')`)
        : O.some(sql`(${column} IS NOT NULL AND ${column} <> '')`)
    )

    // Name, SKU and description. "Is not" and "does not contain" include an item with no description: it does not contain the
    // text either. "Contains" is `instr`, not LIKE: the value is plain text ("50%" finds "50%"), and D1 refuses a LIKE
    // pattern over 50 bytes, which a filter of 200 characters can be. SQLite's `lower` folds ASCII letters only, as
    // LIKE does, so "bolt" finds "Bolt" but "é" does not find "É".
    const textCondition: {
      (operand: FilterOperand): (column: SQL) => O.Option<SQL>
      (column: SQL, operand: FilterOperand): O.Option<SQL>
    } = dual(2, (column: SQL, operand: FilterOperand): O.Option<SQL> =>
      FilterOperand.matchOrElse(
        operand,
        {
          isEmpty: ({ operator }) => emptyCondition(column, operator),
          isNotEmpty: ({ operator }) => emptyCondition(column, operator),
          iLike: ({ value }) => O.some(sql`(instr(lower(${column}), lower(${value})) > 0)`),
          notILike: ({ value }) => O.some(sql`(${column} IS NULL OR instr(lower(${column}), lower(${value})) = 0)`),
          eq: ({ value }) => O.some(sql`(${column} = ${value})`),
          ne: ({ value }) => O.some(sql`(${column} IS NOT ${value})`)
        },
        () => O.none<SQL>()
      )
    )

    const categoryFilterValue = (value: string): string => {
      const category = categoryFromWord(value)
      return O.isSome(category) ? category.value : value
    }

    // A list is one JSON parameter read with json_each, so fifty units are one bound value of D1's hundred.
    const selectCondition = Effect.fn("Items.selectCondition")(function* ({
      column,
      operand,
      valueOf
    }: {
      readonly column: SQL
      readonly operand: FilterOperand
      readonly valueOf: (value: string) => string
    }): Effect.fn.Return<O.Option<SQL>> {
      const { operator } = operand
      if (emptyOperand(operand)) return emptyCondition(column, operator)
      if (equalOperand(operand)) {
        return O.some(
          FilterOperator.is.eq(operator)
            ? sql`(${column} = ${valueOf(operand.value)})`
            : sql`(${column} <> ${valueOf(operand.value)})`
        )
      }
      if (!arrayOperand(operand)) return O.none()
      const json = yield* StringList.encodeEffect(A.map(operand.value, valueOf)).pipe(
        ownValue("Items.page: a filter's list of values did not encode as a JSON list")
      )
      return O.some(
        FilterOperator.is.inArray(operator)
          ? sql`(${column} IN (SELECT value FROM json_each(${json})))`
          : sql`(${column} NOT IN (SELECT value FROM json_each(${json})))`
      )
    })

    // Unknown flags are dropped. Both flags in a list cover every item.
    const flagCondition: {
      (operand: FilterOperand): (column: SQL) => O.Option<SQL>
      (column: SQL, operand: FilterOperand): O.Option<SQL>
    } = dual(2, (column: SQL, operand: FilterOperand): O.Option<SQL> => {
      const { operator } = operand
      if (equalOperand(operand)) {
        return O.map(FlagOperand.decodeUnknownOption(operand.value), (flag) =>
          FilterOperator.is.eq(operator) ? sql`(${column} = ${flag})` : sql`(${column} <> ${flag})`
        )
      }
      if (!arrayOperand(operand)) return O.none()
      const flags = A.dedupe(A.filterMap(operand.value, Filter.fromPredicateOption(FlagOperand.decodeUnknownOption)))
      if (!A.isReadonlyArrayNonEmpty(flags)) return O.none()
      return O.some(
        FilterOperator.is.inArray(operator) ? sql`(${inArray(column, flags)})` : sql`(${notInArray(column, flags)})`
      )
    })

    // A number: the quantity as typed, the unit cost in dollars. "Is not" includes a
    // item with no price, as it does for text.
    const numberCondition: {
      (operand: FilterOperand, read: typeof costFilter): (column: SQL) => O.Option<SQL>
      (column: SQL, operand: FilterOperand, read: typeof costFilter): O.Option<SQL>
    } = dual(
      3,
      // A list of numbers and a text match are no number filter.
      (column: SQL, operand: FilterOperand, read: typeof costFilter): O.Option<SQL> =>
        FilterOperand.matchOrElse(
          operand,
          {
            isEmpty: () => O.some(sql`(${column} IS NULL)`),
            isNotEmpty: () => O.some(sql`(${column} IS NOT NULL)`),
            isBetween: ({ value }) =>
              O.flatMap(read.range(value), ([from, to]) => {
                const clauses = [
                  ...from.pipe(
                    O.map((cents) => sql`${column} >= ${cents}`),
                    A.fromOption
                  ),
                  ...to.pipe(
                    O.map((cents) => sql`${column} <= ${cents}`),
                    A.fromOption
                  )
                ]
                return A.isReadonlyArrayNonEmpty(clauses) ? O.some(sql`(${joined(clauses, "AND")})`) : O.none()
              }),
            eq: ({ value }) => O.map(read.amount(value), (cents) => sql`(${column} = ${cents})`),
            ne: ({ value }) => O.map(read.amount(value), (cents) => sql`(${column} IS NOT ${cents})`),
            lt: ({ value }) => O.map(read.amount(value), (cents) => sql`(${column} < ${cents})`),
            lte: ({ value }) => O.map(read.amount(value), (cents) => sql`(${column} <= ${cents})`),
            gt: ({ value }) => O.map(read.amount(value), (cents) => sql`(${column} > ${cents})`),
            gte: ({ value }) => O.map(read.amount(value), (cents) => sql`(${column} >= ${cents})`)
          },
          () => O.none<SQL>()
        )
    )

    // A filter is read by its column's variant, never by the variant the request claims for it.
    const condition = Effect.fn("Items.condition")(function* (
      filter: ItemFilter
    ): Effect.fn.Return<O.Option<SQL>, never> {
      const operand = FilterOperand.decodeUnknownOption(filter)
      if (O.isNone(operand)) return O.none()
      const stored = filterColumns[filter.id]
      // The cost is exact text in the table and a number in a comparison.
      const column = filter.id === "unitCost" ? sql`CAST(${stored} AS REAL)` : sql`${stored}`
      return yield* ItemFilterVariant.match(itemFilterVariants[filter.id], {
        text: () => Effect.succeed(textCondition(column, operand.value)),
        select: () =>
          filter.id === "isActive" || filter.id === "lotTracked"
            ? Effect.succeed(flagCondition(column, operand.value))
            : selectCondition({
                column,
                operand: operand.value,
                valueOf: filter.id === "category" ? categoryFilterValue : identity
              }),
        number: () =>
          Effect.succeed(numberCondition(column, operand.value, filter.id === "unitCost" ? costFilter : quantityFilter))
      })
    })

    const orderBy = (entry: ItemSort): SQL => {
      const { column, kind } = sortColumns[entry.id]
      const direction = entry.desc ? sql.raw("DESC") : sql.raw("ASC")
      // An item with no reorder point or date has nothing to be ordered by, so it goes after the ones that have
      // one whichever way they run. The cost is exact text, ordered as the number it says.
      return SortKind.$match(kind, {
        Text: (): SQL => sql`${column} COLLATE NOCASE ${direction}`,
        Cost: (): SQL => sql`CAST(${column} AS REAL) ${direction}`,
        EmptyLast: (): SQL => sql`(${column} IS NULL) ASC, ${column} ${direction}`,
        Stored: (): SQL => sql`${column} ${direction}`
      })
    }

    // How each search word is compared: a word long enough to be a typo is first looked up as typed, and read
    // with one letter different only when no item of the organization holds it.
    const searchPlan: {
      (
        organizationId: OrganizationId
      ): (search: string) => Effect.Effect<ReadonlyArray<WordMatch>, S.SchemaError | D1Error>
      (search: string, organizationId: OrganizationId): Effect.Effect<ReadonlyArray<WordMatch>, S.SchemaError | D1Error>
    } = dual(
      2,
      Effect.fn("Items.searchPlan")(function* (
        search: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<WordMatch>, S.SchemaError | D1Error> {
        const words = searchWords(search)
        const checks = wordsToCheck(words)
        // The counts only: a word a person typed is theirs, and stays out of the spans and the logs.
        yield* Span.note({ "items.search.words": words.length })
        if (!A.isReadonlyArrayNonEmpty(checks)) return plan({ words, found: [] })
        const answers = yield* asTyped(AsTypedRequest.make({ org: organizationId, phrases: A.map(checks, phrase) }))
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
    const pageSpan: {
      (
        query: ItemQuery
      ): <R>(effect: Effect.Effect<ItemPage, StorageFailure, R>) => Effect.Effect<ItemPage, StorageUnavailable, R>
      <R>(
        effect: Effect.Effect<ItemPage, StorageFailure, R>,
        query: ItemQuery
      ): Effect.Effect<ItemPage, StorageUnavailable, R>
    } = dual(
      2,
      <R>(
        effect: Effect.Effect<ItemPage, StorageFailure, R>,
        query: ItemQuery
      ): Effect.Effect<ItemPage, StorageUnavailable, R> =>
        effect.pipe(
          storageRefused({ step: "Items.page", during: "Read" }),
          Span.before({
            "items.filters": query.filters.length,
            "items.sorts": query.sorting.length,
            "items.page": query.page,
            "items.per_page": query.perPage
          }),
          Span.after((found) => ({ "items.total": found.total, "db.response.returned_rows": found.data.length })),
          Span.outcome()
        )
    )

    const page: ItemStoreShape["page"] = dual(
      2,
      Effect.fn("Items.page")(function* (
        self: ItemQuery,
        organizationId: OrganizationId
      ): Effect.fn.Return<ItemPage, S.SchemaError | D1Error> {
        const read = yield* Effect.forEach(self.filters, condition, { concurrency: 1 })
        const conditions = A.getSomes(read)
        const filters = A.isReadonlyArrayNonEmpty(conditions)
          ? O.some(joined(conditions, self.joinOperator === "and" ? "AND" : "OR"))
          : O.none<SQL>()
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
        // runs the way the last column does, so when SKU leads the ordering, SQLite can produce SKU Z-to-A order with a backward scan of an index that matches the organization scope, SKU’s `NOCASE` collation, and the `id` tie-break, not a sort.
        const tieBreak = A.last(sorting).pipe(O.exists((entry) => entry.desc)) ? desc(item.id) : asc(item.id)
        const order = [...ranked, ...A.map(sorting, orderBy), tieBreak]
        const offset = (self.page - 1) * self.perPage
        const rowsOf = yield* pageRows({ narrowed, order })
        const countOf = yield* pageCount(narrowed)
        // One batch, so the page and the count describe the same moment.
        const [data, count] = yield* batch([
          rowsOf(PageRequest.make({ org: organizationId, perPage: self.perPage, offset })),
          countOf(organizationId)
        ])
        const total = yield* O.match(A.head(count), {
          onNone: () => Effect.die(Invariant.make({ message: "item count returned no row" })),
          onSome: (row) => Effect.succeed(row.n)
        })
        return ItemPage.make({ data, total, pageCount: Math.ceil(total / self.perPage) })
      }, pageSpan)
    )

    const facets: ItemStoreShape["facets"] = Effect.fn("Items.facets")(
      function* (organizationId: OrganizationId): Effect.fn.Return<ItemFacets, D1Error> {
        const [category, uom, isActive, lotTracked, summaries] = yield* batch([
          categoryCounts(organizationId),
          uomCounts(organizationId),
          activeCounts(organizationId),
          lotCounts(organizationId),
          totals(organizationId)
        ])
        // An aggregate without GROUP BY always answers one row.
        const answered = A.head(summaries)
        if (O.isNone(answered)) return yield* Effect.die(Invariant.make({ message: "the totals answered no row" }))
        return { ...answered.value, category, uom, isActive, lotTracked }
      },
      storageRefused({ step: "Items.facets", during: "Read" })
    )

    const findItem = SqlSchema.findOneOption({
      Request: S.Struct({ org: OrganizationId, id: S.String }),
      Result: StoredItemFromRow,
      execute: ({ org, id }) =>
        query((db) =>
          db
            .select(itemSelection)
            .from(item)
            .where(and(eq(item.organizationId, org), eq(item.id, id)))
        )
    })
    // True while the item is at the revision the edit was made on and holds something other than the edit says.
    const editable = ({ db, r }: { readonly db: DrizzleBuilders; readonly r: EditRequest.Encoded }): SQL =>
      exists(
        db
          .select({ one: sql`1` })
          .from(item)
          .where(
            and(
              eq(item.organizationId, r.org),
              eq(item.id, r.id),
              eq(item.revision, r.edit.revision),
              // Compare only supplied keys. A null clears the column. An omitted key keeps its value.
              or(
                ...A.map(Struct.keys(r.edit.columns), (column) => sql`${item[column]} IS NOT ${r.edit.columns[column]}`)
              )
            )
          )
      )
    // The audit line first, while the condition can still be true, then the change under the same condition.
    const editedLine = yield* Drizzle.statement({
      Request: EditRequest,
      Result: NoRows,
      build: ({ request: r, db }) =>
        db.insert(activity).select(
          db
            .select(
              activityColumns(r, {
                action: sql`'ItemEdited'`.as("action"),
                detail: sql`''`.as("detail"),
                fact: sql`json_object('_tag', 'ItemEdited', 'sku', ${item.sku}, 'name', ${r.edit.columns.name})`.as(
                  "fact"
                )
              })
            )
            .from(item)
            .where(and(eq(item.organizationId, r.org), eq(item.id, r.id), editable({ db, r })))
        )
    })
    const editItem = yield* Drizzle.statement({
      Request: EditRequest,
      Result: S.Array(StoredItemFromRow),
      build: ({ request: r, db }) =>
        db
          .update(item)
          .set({
            ...r.edit.columns,
            revision: sql`${item.revision} + 1`,
            updatedById: r.actor,
            updatedBy: r.name,
            updatedAt: r.at
          })
          .where(and(eq(item.organizationId, r.org), eq(item.id, r.id), editable({ db, r })))
          .returning(itemSelection)
    })
    const editHandler: {
      (options: { readonly actor: Member; readonly change: ItemEdit }): (self: string) => Effect.Effect<EditOutcome>
      (self: string, options: { readonly actor: Member; readonly change: ItemEdit }): Effect.Effect<EditOutcome>
    } = dual(
      2,
      Effect.fn("Items.edit")(
        function* (
          self: string,
          options: { readonly actor: Member; readonly change: ItemEdit }
        ): Effect.fn.Return<EditOutcome, S.SchemaError | D1Error> {
          const { actor, change } = options
          const at = yield* DateTime.now
          const activity = yield* random.uuidV4()
          const operator = yield* actingOperatorName
          const request = EditRequest.make({
            org: actor.organizationId,
            actor: actor.id,
            name: actor.name,
            id: self,
            activity,
            at,
            operator,
            edit: change
          })
          const [, edited] = yield* batch([editedLine(request), editItem(request)])
          const written = A.head(edited)
          if (O.isSome(written)) return EditOutcome.cases.Edited.make({ item: written.value })
          // Nothing was written: the item is gone, already says what the edit says, or was changed by someone else.
          const now = yield* findItem({ org: actor.organizationId, id: self })
          if (O.isNone(now)) return EditOutcome.cases.Missing.make({})
          const stored = now.value
          return sameAsEdit(stored, change)
            ? EditOutcome.cases.Same.make({ item: stored })
            : EditOutcome.cases.Changed.make({ item: stored })
        },
        storageRefused({ step: "Items.edit", during: "Write" })
      )
    )

    const edit: ItemStoreShape["edit"] = dual(3, (self: string, actor: Member, change: ItemEdit) =>
      editHandler(self, { actor, change })
    )
    return ItemStore.of({ page, facets, edit })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provide(Drizzle.layer))
