/**
 * The catalog's ports in memory: the twins a test runs the handlers on. One state holds what the tables hold, and
 * each write is one pure step from a state to the next, as each write on D1 is one atomic batch. The one thing not
 * to break: a twin answers what the D1 adapter answers. Where the adapter guards a write ("the import is still
 * open", "this confirm is in force", "the item is at revision 1"), the twin checks the same thing in the same order.
 *
 * **Details**
 *
 * Two things a twin does not imitate, and a test of them belongs on D1: the size limits of a stored value, and the
 * search's forgiveness of one wrong letter (the twin finds a word only as it is typed).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as Span from "@beep/observability/Span"

import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemFacets } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { FilterOperator } from "@inventory/catalog-contract/Item/values/FilterOperator.value"
import type { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemFilterColumn } from "@inventory/catalog-contract/Item/values/ItemFilterColumn.value"
import type { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { ItemSortColumn } from "@inventory/catalog-contract/Item/values/ItemSortColumn.value"
import { isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import {
  Suggestion,
  suggestionFromStored,
  suggestionToStored
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Category, categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Activity } from "@inventory/kernel/Activity"
import { DownloadFact } from "@inventory/kernel/ActivityCatalog"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { Answerer } from "./Answer/Answerer.port.ts"
import { ModelAllowance } from "./Answer/ModelAllowance.port.ts"
import type { AssistantLogShape } from "./Assistant/AssistantLog.port.ts"
import { AssistantLog } from "./Assistant/AssistantLog.port.ts"
import type { CatalogPorts } from "./Catalog.ports.ts"
import {
  MemChange,
  MemConfirm,
  MemDraft,
  MemItem,
  MemOutcome,
  MemReplaced,
  MemSuggestion,
  MemUpdate,
  MemUpload
} from "./CatalogRows.memory.ts"
import type { ImportStoreShape } from "./Import/ImportStore.port.ts"
import { ImportStore } from "./Import/ImportStore.port.ts"
import { DraftStatus } from "./Import/values/DraftStatus.value.ts"
import { searchWords } from "./Item/ItemSearch.rules.ts"
import type { ItemStoreShape } from "./Item/ItemStore.port.ts"
import { ItemStore } from "./Item/ItemStore.port.ts"
import { sameAsEdit } from "./Item/StoredItemEdit.rules.ts"
import { EditOutcome } from "./Item/values/EditOutcome.value.ts"
import type { SuggestionStoreShape } from "./Suggestion/SuggestionStore.port.ts"
import { SuggestionStore } from "./Suggestion/SuggestionStore.port.ts"
import type { StoreSuggestions } from "./Suggestion/values/StoreSuggestions.value.ts"
import { $I } from "./internal/identity.ts"
import { memoryConfirms } from "./internal/memoryConfirms.ts"
import { memoryDrafts } from "./internal/memoryDrafts.ts"
import { isOpen, line } from "./internal/memoryState.ts"
import { memoryUploads } from "./internal/memoryUploads.ts"

/**
 * The records held by the catalog's memory adapters.
 *
 * **Details**
 *
 * Everything the catalog keeps, as the twins hold it.
 *
 * @category models
 */
export class CatalogState extends S.Opaque<CatalogState, { readonly brand: unique symbol }>()(
  S.Struct({
    uploads: S.Array(MemUpload).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemUpload>))),
    drafts: S.Array(MemDraft).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemDraft>))),
    items: S.Array(MemItem).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemItem>))),
    confirms: S.Array(MemConfirm).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemConfirm>))),
    outcomes: S.Array(MemOutcome).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemOutcome>))),
    changes: S.Array(MemChange).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemChange>))),
    replaced: S.Array(MemReplaced).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemReplaced>))),
    suggestions: S.Array(MemSuggestion).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemSuggestion>))),
    downloads: S.Array(
      S.Struct({ id: S.String, organizationId: S.String, actorId: S.String, fact: DownloadFact })
    ).pipe(S.withConstructorDefault(Effect.sync(() => []))),
    activity: S.Array(Activity).pipe(S.withConstructorDefault(Effect.sync(A.empty<Activity>)))
  }).pipe($I.annotate("CatalogState", { description: "The records held by the catalog's memory adapters." }))
) {}
export declare namespace CatalogState {
  /**
   * The `CatalogState` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly uploads: ReadonlyArray<MemUpload.Encoded>
    readonly drafts: ReadonlyArray<MemDraft.Encoded>
    readonly items: ReadonlyArray<MemItem.Encoded>
    readonly confirms: ReadonlyArray<MemConfirm.Encoded>
    readonly outcomes: ReadonlyArray<MemOutcome.Encoded>
    readonly changes: ReadonlyArray<MemChange.Encoded>
    readonly replaced: ReadonlyArray<MemReplaced.Encoded>
    readonly suggestions: ReadonlyArray<MemSuggestion.Encoded>
    readonly downloads: ReadonlyArray<{
      readonly id: string
      readonly organizationId: string
      readonly actorId: string
      readonly fact: DownloadFact.Encoded
    }>
    readonly activity: ReadonlyArray<{
      readonly id: string
      readonly organizationId: string
      readonly actorId: string
      readonly actorName: string
      readonly action: string
      readonly actionLabel?: string
      readonly detail: string
      readonly agent: string | null
      readonly reference: string | null
      readonly createdAt: string
    }>
  }
}

/**
 * The state the catalog's twins share, as one `Ref`.
 *
 * @category services
 */
export interface CatalogMemoryRefShape extends Ref.Ref<CatalogState> {}

/**
 * The state the catalog's twins share. A test reads it to see what a handler stored.
 *
 * @category services
 */
export class CatalogMemoryRef extends Context.Service<CatalogMemoryRef, CatalogMemoryRefShape>()(
  $I.id("CatalogMemoryRef")
) {
  /** An empty catalog. */
  static readonly layer: Layer.Layer<CatalogMemoryRef> = Layer.effect(CatalogMemoryRef, Ref.make(CatalogState.make({})))
}

// -- Items: the page's questions, answered over a list --------------------------------------------------------

const textOf: {
  (item: StoredItem, column: ItemFilter["id"]): O.Option<string>
  (column: ItemFilter["id"]): (item: StoredItem) => O.Option<string>
} = dual(2, (item: StoredItem, column: ItemFilter["id"]): O.Option<string> =>
  ItemFilterColumn.match(column, {
    name: () => O.some(item.name),
    sku: () => O.some(item.sku),
    description: () => item.description,
    category: () => O.some(categoryWords[item.category]),
    uom: () => O.some(item.uom),
    isActive: () => O.some(`${isActive(item.stocking)}`),
    lotTracked: () => O.some(`${item.lotTracked}`),
    quantityOnHand: () => O.some(`${item.quantityOnHand}`),
    unitCost: () => item.unitCost.pipe(costDigits, O.some)
  })
)

const numberOf: {
  (item: StoredItem, column: ItemFilter["id"]): O.Option<number>
  (column: ItemFilter["id"]): (item: StoredItem) => O.Option<number>
} = dual(2, (item: StoredItem, column: ItemFilter["id"]): O.Option<number> =>
  ItemFilterColumn.matchOrElse(
    column,
    {
      quantityOnHand: () => O.some(item.quantityOnHand),
      unitCost: () => O.some(Number(costDigits(item.unitCost)))
    },
    () => O.none()
  )
)

const listOf = (value: ItemFilter["value"]): ReadonlyArray<string> => (P.isString(value) ? [value] : value)

const asNumber = (text: string): O.Option<number> =>
  Str.isEmpty(Str.trim(text)) || !Number.isFinite(Number(text)) ? O.none() : O.some(Number(text))

/**
 * The text a value an item leaves out is compared as: empty, as the adapter's `IS NULL OR ... NOT LIKE` and
 * `IS NULL OR = ''` treat a column with no value.
 */
const leftOutText = ""

// None: the filter is half-typed or does not suit its column, and is left out, as the adapter leaves it out.
const passes: {
  (item: StoredItem, filter: ItemFilter): O.Option<boolean>
  (filter: ItemFilter): (item: StoredItem) => O.Option<boolean>
} = dual(2, (item: StoredItem, filter: ItemFilter): O.Option<boolean> => {
  const has = O.filter(textOf(item, filter.id), Str.isNonEmpty)
  const supplied = listOf(filter.value)
  const values = ItemFilterColumn.is.category(filter.id)
    ? A.map(supplied, (value) => (S.is(Category)(value) ? categoryWords[value] : value))
    : supplied
  const typed = O.filter(A.head(values), Str.isNonEmpty)
  const filled = O.isSome(has)
  const text = O.match(has, { onNone: () => leftOutText, onSome: Str.toLowerCase })
  const number = numberOf(item, filter.id)
  // On a column of numbers each comparison reads the typed value as a number; on any other only eq and ne compare, as
  // text.
  const asNumbers = (compare: (n: number, wanted: number) => boolean): O.Option<boolean> =>
    O.flatMap(number, (n) => O.map(O.flatMap(typed, asNumber), (wanted) => compare(n, wanted)))
  const equal = (same: boolean): O.Option<boolean> =>
    O.match(number, {
      onNone: () => O.map(typed, (first) => (Str.toLowerCase(first) === text) === same),
      onSome: (n) => O.map(O.flatMap(typed, asNumber), (wanted) => (n === wanted) === same)
    })
  return FilterOperator.match(filter.operator, {
    isEmpty: () => O.some(!filled),
    isNotEmpty: () => O.some(filled),
    iLike: () => O.map(typed, (first) => Str.includes(Str.toLowerCase(first))(text)),
    notILike: () => O.map(typed, (first) => !Str.includes(Str.toLowerCase(first))(text)),
    inArray: () =>
      A.isReadonlyArrayEmpty(values) ? O.none() : O.some(A.some(values, (value) => Str.toLowerCase(value) === text)),
    notInArray: () =>
      A.isReadonlyArrayEmpty(values) ? O.none() : O.some(!A.some(values, (value) => Str.toLowerCase(value) === text)),
    eq: () => equal(true),
    ne: () => equal(false),
    lt: () => asNumbers((n, wanted) => n < wanted),
    lte: () => asNumbers((n, wanted) => n <= wanted),
    gt: () => asNumbers((n, wanted) => n > wanted),
    gte: () => asNumbers((n, wanted) => n >= wanted),
    isBetween: () =>
      O.flatMap(number, (n) => {
        const low = O.flatMap(A.get(values, 0), asNumber)
        const high = O.flatMap(A.get(values, 1), asNumber)
        if (O.isNone(low) && O.isNone(high)) return O.none()
        return O.some(!O.exists(low, (min) => n < min) && !O.exists(high, (max) => n > max))
      })
  })
})

/** Where an item that leaves a sorted value out goes: before every value, as SQLite orders an empty column first. */
const sortsFirst = { count: -1, day: "" } as const

const sortKey: {
  (item: StoredItem, column: ItemSort["id"]): string | number
  (column: ItemSort["id"]): (item: StoredItem) => string | number
} = dual(2, (item: StoredItem, column: ItemSort["id"]): string | number =>
  ItemSortColumn.match(column, {
    name: () => Str.toLowerCase(item.name),
    sku: () => item.sku,
    category: () => item.category,
    uom: () => item.uom,
    unitCost: () => Number(costDigits(item.unitCost)),
    quantityOnHand: () => item.quantityOnHand,
    reorderPoint: () => O.match(item.reorderPoint, { onNone: () => sortsFirst.count, onSome: identity }),
    firstReceivedOn: () => O.match(item.firstReceivedOn, { onNone: () => sortsFirst.day, onSome: identity }),
    createdAt: () => DateTime.toEpochMillis(item.createdAt)
  })
)

const compareBy = (sorting: ReadonlyArray<ItemSort>): Order.Order<StoredItem> =>
  Order.combineAll([
    ...A.map(sorting, (sort): Order.Order<StoredItem> => (a, b) => {
      const left = sortKey(a, sort.id)
      const right = sortKey(b, sort.id)
      if (left === right) return 0
      const up = left < right ? -1 : 1
      return sort.desc ? (up === -1 ? 1 : -1) : up
    }),
    Order.mapInput(Order.String, (item: StoredItem) => item.sku)
  ])

const pageOf: {
  (items: ReadonlyArray<StoredItem>, query: ItemQuery): ItemPage
  (query: ItemQuery): (items: ReadonlyArray<StoredItem>) => ItemPage
} = dual(2, (items: ReadonlyArray<StoredItem>, query: ItemQuery): ItemPage => {
  const words = A.map(searchWords(query.search), Str.toLowerCase)
  const haystack = (item: StoredItem): string =>
    Str.toLowerCase(
      A.join(
        [item.sku, item.name, ...A.fromOption(item.description), categoryWords[item.category], A.join(item.tags, " ")],
        " "
      )
    )
  const searched = A.filter(items, (item) => A.every(words, (word) => Str.includes(word)(haystack(item))))
  const narrowed = A.filter(searched, (item) => {
    const verdicts = A.filterMap(
      query.filters,
      Filter.fromPredicateOption((filter) => passes(item, filter))
    )
    if (A.isReadonlyArrayEmpty(verdicts)) return true
    return query.joinOperator === "and" ? A.every(verdicts, (ok) => ok) : A.some(verdicts, (ok) => ok)
  })
  const sorted = A.sort(narrowed, Order.make(compareBy(query.sorting)))
  const from = (query.page - 1) * query.perPage
  return ItemPage.make({
    data: A.take(A.drop(sorted, from), query.perPage),
    pageCount: Math.ceil(sorted.length / query.perPage),
    total: sorted.length
  })
})

const facetsOf = (items: ReadonlyArray<StoredItem>): ItemFacets => {
  const counts = (read: (item: StoredItem) => string) =>
    A.map(
      A.sort(
        R.toEntries(A.groupBy(items, read)),
        Order.mapInput(Order.String, ([value]: readonly [string, unknown]) => value)
      ),
      ([value, group]) => ({ value, count: group.length })
    )
  const range = (read: (item: StoredItem) => number) => {
    const values = A.map(items, read)
    return A.isReadonlyArrayNonEmpty(values)
      ? { min: O.some(A.min(values, Order.Number)), max: O.some(A.max(values, Order.Number)) }
      : { min: O.none<number>(), max: O.none<number>() }
  }
  return {
    total: items.length,
    category: counts((item) => item.category),
    uom: counts((item) => item.uom),
    isActive: counts((item) => `${isActive(item.stocking)}`),
    lotTracked: counts((item) => `${item.lotTracked}`),
    quantityOnHand: range((item) => item.quantityOnHand),
    unitCost: range((item) => Number(costDigits(item.unitCost)))
  }
}

// -- The twins ------------------------------------------------------------------------------------------------------

/**
 * `ImportStore` in memory.
 *
 * @category layers
 */
export const ImportStoreMemory: Layer.Layer<ImportStore, never, CatalogMemoryRef> = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const random = yield* SecureRandom.SecureRandom
    const uploads = memoryUploads({ ref, random })
    const drafts = memoryDrafts({ ref, random })
    const confirms = memoryConfirms({ ref, random })
    const beginUpload: ImportStoreShape["beginUpload"] = uploads.beginUpload
    const findUpload: ImportStoreShape["findUpload"] = uploads.findUpload
    const putChunk: ImportStoreShape["putChunk"] = uploads.putChunk
    const uploadChunks: ImportStoreShape["uploadChunks"] = uploads.uploadChunks
    const finishUpload: ImportStoreShape["finishUpload"] = uploads.finishUpload
    const discardUpload: ImportStoreShape["discardUpload"] = uploads.discardUpload
    const find: ImportStoreShape["find"] = drafts.find
    const listOpen: ImportStoreShape["listOpen"] = drafts.listOpen
    const listPast: ImportStoreShape["listPast"] = confirms.listPast
    const remove: ImportStoreShape["remove"] = drafts.remove
    const decisions: ImportStoreShape["decisions"] = drafts.decisions
    const decide: ImportStoreShape["decide"] = drafts.decide
    const choices: ImportStoreShape["choices"] = drafts.choices
    const matchColumn: ImportStoreShape["matchColumn"] = drafts.matchColumn
    const createdRows: ImportStoreShape["createdRows"] = confirms.createdRows
    const reopen: ImportStoreShape["reopen"] = drafts.reopen
    const changes: ImportStoreShape["changes"] = confirms.changes
    const table: ImportStoreShape["table"] = drafts.table
    const storedAmong: ImportStoreShape["storedAmong"] = confirms.storedAmong
    const fixed: ImportStoreShape["fixed"] = confirms.fixed
    const commit: ImportStoreShape["commit"] = confirms.commit
    const takeBack: ImportStoreShape["takeBack"] = confirms.takeBack
    const failed: ImportStoreShape["failed"] = confirms.failed
    const confirmFailed: ImportStoreShape["confirmFailed"] = confirms.confirmFailed
    const history: ImportStoreShape["history"] = confirms.history
    const takeBackState: ImportStoreShape["takeBackState"] = confirms.takeBackState
    const takeBackCounts: ImportStoreShape["takeBackCounts"] = confirms.takeBackCounts
    const outcomes: ImportStoreShape["outcomes"] = confirms.outcomes
    const items: ImportStoreShape["items"] = confirms.items
    const sameDownload = S.toEquivalence(DownloadFact)
    const recordDownload: ImportStoreShape["recordDownload"] = Effect.fn("Imports.recordDownload")(
      ({ audit, fact }: Parameters<ImportStoreShape["recordDownload"]>[0]) =>
        Ref.modify(ref, (state) => {
          const current = A.some(
            state.drafts,
            (entry) =>
              entry.organizationId === audit.organizationId &&
              entry.draft.id === fact.importId &&
              entry.draft.revision === fact.revision &&
              DraftStatus.is.Open(entry.draft.status) === DownloadFact.guards.ReviewDownload(fact)
          )
          if (!current) return [false, state] as const
          const previous = A.findFirst(
            state.downloads,
            (line) => line.organizationId === audit.organizationId && line.id === audit.id
          )
          if (O.isSome(previous))
            return [previous.value.actorId === audit.actorId && sameDownload(previous.value.fact, fact), state] as const
          if (A.some(state.activity, (line) => line.organizationId === audit.organizationId && line.id === audit.id))
            return [false, state] as const
          return [
            true,
            {
              ...state,
              activity: A.append(state.activity, audit),
              downloads: A.append(state.downloads, {
                id: audit.id,
                actorId: audit.actorId,
                organizationId: audit.organizationId,
                fact
              })
            }
          ] as const
        }).pipe(
          Span.before({ "import.id": fact.importId, "import.revision": fact.revision, "import.rows": fact.rows }),
          Span.outcome((recorded) => !recorded)
        )
    )
    return ImportStore.of({
      recordDownload,
      beginUpload,
      findUpload,
      putChunk,
      uploadChunks,
      finishUpload,
      discardUpload,
      find,
      listOpen,
      listPast,
      remove,
      decisions,
      decide,
      choices,
      matchColumn,
      createdRows,
      reopen,
      changes,
      table,
      storedAmong,
      fixed,
      commit,
      takeBack,
      failed,
      confirmFailed,
      history,
      takeBackState,
      takeBackCounts,
      outcomes,
      items
    })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `ItemStore` in memory, over the same items the import store writes.
 *
 * @category layers
 */
export const ItemStoreMemory: Layer.Layer<ItemStore, never, CatalogMemoryRef> = Layer.effect(
  ItemStore,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const random = yield* SecureRandom.SecureRandom
    const of: {
      (organizationId: OrganizationId): (state: CatalogState) => ReadonlyArray<StoredItem>
      (state: CatalogState, organizationId: OrganizationId): ReadonlyArray<StoredItem>
    } = dual(2, (state: CatalogState, organizationId: OrganizationId): ReadonlyArray<StoredItem> =>
      A.map(
        A.filter(state.items, (entry) => entry.organizationId === organizationId),
        (entry) => entry.item
      )
    )
    const page: ItemStoreShape["page"] = dual(
      2,
      Effect.fnUntraced(function* (self: ItemQuery, organizationId: OrganizationId): Effect.fn.Return<ItemPage> {
        const state = yield* Ref.get(ref)
        return pageOf(of(state, organizationId), self)
      })
    )
    const facets: ItemStoreShape["facets"] = Effect.fnUntraced(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ItemFacets> {
      const state = yield* Ref.get(ref)
      return facetsOf(of(state, organizationId))
    })
    const edit: ItemStoreShape["edit"] = dual(
      3,
      Effect.fnUntraced(function* (self: string, actor: Member, change: ItemEdit): Effect.fn.Return<EditOutcome> {
        const lineId = yield* random.uuidV4()
        const at = yield* DateTime.now
        return yield* Ref.modify(ref, (state): readonly [EditOutcome, CatalogState] => {
          const org = actor.organizationId
          const found = A.findFirst(state.items, (entry) => entry.organizationId === org && entry.item.id === self)
          if (O.isNone(found)) return [EditOutcome.cases.Missing.make({}), state]
          const stored = found.value.item
          const same = sameAsEdit(stored, change)
          // Written only while the item is at the revision the edit was made on and holds something else.
          if (stored.revision !== change.revision || same) {
            return [
              same ? EditOutcome.cases.Same.make({ item: stored }) : EditOutcome.cases.Changed.make({ item: stored }),
              state
            ]
          }
          const item: StoredItem = {
            ...stored,
            name: change.name,
            description: change.description,
            category: change.category,
            uom: change.uom,
            unitCost: change.unitCost,
            quantityOnHand: change.quantityOnHand,
            reorderPoint: change.reorderPoint,
            stocking: change.stocking,
            lotTracked: change.lotTracked,
            firstReceivedOn: change.firstReceivedOn,
            revision: stored.revision + 1
          }
          return [
            EditOutcome.cases.Edited.make({ item }),
            {
              ...state,
              items: A.map(state.items, (entry) =>
                entry === found.value
                  ? { ...entry, item, updated: O.some(MemUpdate.make({ by: actor.name, at })) }
                  : entry
              ),
              activity: A.append(
                state.activity,
                line({
                  id: lineId,
                  organizationId: org,
                  actorId: actor.id,
                  actorName: actor.name,
                  action: "EditedAnItem",
                  detail: `${stored.sku} ${change.name}`,
                  at
                })
              )
            }
          ]
        })
      })
    )
    return ItemStore.of({ page, facets, edit })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `SuggestionStore` in memory.
 *
 * @category layers
 */
export const SuggestionStoreMemory: Layer.Layer<SuggestionStore, never, CatalogMemoryRef> = Layer.effect(
  SuggestionStore,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const where = (suggestion: Suggestion): string =>
      Suggestion.match(suggestion, {
        Column: (column) => `:${column.field}`,
        Name: (cell) => `${cell.rowId}:name`,
        Category: (cell) => `${cell.rowId}:category`
      })
    const list: SuggestionStoreShape["list"] = dual(
      2,
      Effect.fnUntraced(function* (
        self: ImportId,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Suggestion>> {
        const state = yield* Ref.get(ref)
        return A.map(
          A.filter(state.suggestions, (entry) => entry.organizationId === organizationId && entry.importId === self),
          (entry) => entry.suggestion
        )
      })
    )
    const store: SuggestionStoreShape["store"] = Effect.fnUntraced(function* (
      write: StoreSuggestions
    ): Effect.fn.Return<ReadonlyArray<Suggestion>> {
      return yield* Ref.modify(ref, (state): readonly [ReadonlyArray<Suggestion>, CatalogState] => {
        const org = write.audit.organizationId
        // The audit line is written whatever is stored; a suggestion only while the import is open, and only where
        // the row and field have none yet.
        const open = isOpen(state, org, write.draft)
        const made = A.reduce(write.suggestions, A.empty<Suggestion>(), (kept, suggestion) =>
          open &&
          !A.some(
            state.suggestions,
            (old) =>
              old.organizationId === org && old.importId === write.draft && where(old.suggestion) === where(suggestion)
          ) &&
          !A.some(kept, (other) => where(other) === where(suggestion))
            ? A.append(kept, suggestion)
            : kept
        )
        return [
          made,
          {
            ...state,
            suggestions: [
              ...state.suggestions,
              ...A.filterMap(
                made,
                Filter.fromPredicateOption((suggestion) =>
                  O.map(suggestionFromStored(suggestionToStored(suggestion)), (stored) =>
                    MemSuggestion.make({ organizationId: org, importId: write.draft, suggestion: stored })
                  )
                )
              )
            ],
            activity: A.append(state.activity, write.audit)
          }
        ]
      })
    })
    return SuggestionStore.of({ list, store })
  })
)

/**
 * `AssistantLog` in memory: the line joins the others.
 *
 * @category layers
 */
export const AssistantLogMemory: Layer.Layer<AssistantLog, never, CatalogMemoryRef> = Layer.effect(
  AssistantLog,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const record: AssistantLogShape["record"] = Effect.fnUntraced(function* ({
      line
    }: Parameters<AssistantLogShape["record"]>[0]): Effect.fn.Return<void> {
      yield* Ref.update(ref, (state) => ({ ...state, activity: A.append(state.activity, line) }))
    })
    return AssistantLog.of({ record })
  })
)

/**
 * What the catalog in memory is set up with: the model that answers, and how many calls the day allows.
 *
 * @category models
 */
export interface CatalogMemoryOptions {
  readonly answerer: Layer.Layer<Answerer>
  readonly calls: number
}

/**
 * The catalog in memory as most tests want it: no model, and the day's 40 calls, the access context's
 * `dailyModelCalls` (the domain package does not depend on the access context, so the number is written here).
 *
 * @category constants
 */
export const offline: CatalogMemoryOptions = { answerer: Answerer.off, calls: 40 }

/**
 * Every port of the catalog in memory, and the state they share, set up as `options` says: a test that wants a model
 * passes `Answerer.scripted(...)`, and one that wants the allowance used passes `calls: 0`.
 *
 * @category layers
 */
export const catalogMemoryWith = (options: CatalogMemoryOptions): Layer.Layer<CatalogPorts | CatalogMemoryRef> =>
  Layer.mergeAll(
    ImportStoreMemory,
    ItemStoreMemory,
    SuggestionStoreMemory,
    AssistantLogMemory,
    options.answerer,
    ModelAllowance.memory(options.calls)
  ).pipe(Layer.provideMerge(CatalogMemoryRef.layer))

/**
 * Every port of the catalog in memory, `offline`: no model and the day's 40 calls.
 *
 * @category layers
 */
export const catalogMemory: Layer.Layer<CatalogPorts | CatalogMemoryRef> = catalogMemoryWith(offline)
