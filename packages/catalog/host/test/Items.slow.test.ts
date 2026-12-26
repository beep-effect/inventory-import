import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { maxSearch } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { active, inactive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { TookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { editor, edits, stores } from "./support/database.ts"
import { audit, confirm, head, startDraft } from "./support/imports.ts"

const item = ItemFields.make({
  sku: "ABC-0001",
  name: "Oak Shelf",
  description: O.some("Fits 50% offcuts and bracket kits"),
  category: "Components",
  uom: "EA",
  unitCost: BigDecimal.fromStringUnsafe("2"),
  quantityOnHand: 0,
  reorderPoint: O.some(5),
  stocking: active,
  lotTracked: false,
  tags: [],
  firstReceivedOn: O.none(),
  dimensions: O.none(),
  vendors: []
})

const catalog = [
  item,
  ItemFields.make(
    Struct.assign(item, {
      sku: "ABC-0002",
      name: "Steel Bracket",
      description: O.some("Fits 50 offcuts"),
      unitCost: BigDecimal.fromStringUnsafe("5"),
      quantityOnHand: 4
    })
  ),
  ItemFields.make(
    Struct.assign(item, {
      sku: "ABC-0003",
      name: "anchor",
      description: O.none(),
      category: "Supplies",
      unitCost: BigDecimal.fromStringUnsafe("10"),
      quantityOnHand: 9,
      reorderPoint: O.none(),
      stocking: inactive
    } as const)
  ),
  ItemFields.make(
    Struct.assign(item, {
      sku: "ABC-0004",
      name: "Steel Frame",
      description: O.some("Oversize"),
      category: "Supplies",
      uom: "BX",
      unitCost: BigDecimal.fromStringUnsafe("12"),
      quantityOnHand: 17,
      reorderPoint: O.some(8),
      lotTracked: true
    } as const)
  )
]

const fixture = Layer.effectDiscard(
  Effect.gen(function* () {
    const draft = yield* startDraft
    yield* confirm({
      draft,
      rows: A.map(catalog, (item, idx) =>
        PlannedRow.cases.Ready.make({
          rowNumber: idx + 2,
          part: 0,
          sku: item.sku,
          name: item.name,
          item,
          changes: []
        })
      ),
      itemIds: A.map(catalog, (_, idx) => ItemId.make(`00000000-0000-4000-8000-00000000000${idx + 1}`))
    })
  })
).pipe(Layer.provideMerge(stores), Layer.provideMerge(Layer.succeed(CurrentActor, editor)))

const query = { page: 1, perPage: 10, sort: [], filters: [], joinOperator: "and", search: "" } as const
type ItemsNeeds = ImportStore | ItemPages | CurrentActor

const skus = (page: ItemPage) => A.map(page.data, (item) => item.sku)

/** One page of the editor's organization's items, as the model's rows on D1 answer the Items page's query for it. */
const pageOf = Effect.fn("test.pageOf")(function* (
  params: ItemQueryParams
): Effect.fn.Return<ItemPage, StorageUnavailable, ItemPages> {
  const pages = yield* ItemPages
  return yield* pages.page({
    organizationId: editor.organizationId,
    query: ItemQuery.make({
      page: params.page,
      perPage: params.perPage,
      sorting: params.sort,
      filters: params.filters,
      joinOperator: params.joinOperator,
      search: params.search
    })
  })
})

/** Every item of the editor's organization, as the import store holds them, each with its id and revision. */
const storedItems = Effect.fn("test.storedItems")(function* (): Effect.fn.Return<
  ReadonlyArray<StoredItem>,
  StorageUnavailable,
  ImportStore
> {
  const imports = yield* ImportStore
  return yield* imports.items(editor.organizationId)
})

/** A shared model over the items imported once for this suite. */
export interface EditorShape {
  readonly current: Effect.Success<typeof edits>["current"]
  readonly send: Effect.Success<typeof edits>["send"]
  readonly save: Effect.Success<typeof edits>["save"]
  readonly follow: Effect.Success<typeof edits>["follow"]
  readonly remove: Effect.Success<typeof edits>["remove"]
}

class Editor extends Context.Service<Editor, EditorShape>()("@inventory/catalog-host/test/Items.slow.test/Editor") {}

layer(Layer.effect(Editor, edits).pipe(Layer.provideMerge(fixture)))("D1 item reads and member edits", (it) => {
  it.effect(
    "orders by search relevance until an explicit SKU sort is selected",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Forbidden | StorageUnavailable, ItemsNeeds> {
      const search = "bracket"
      const relevance = yield* pageOf(ItemQueryParams.make({ ...query, search }))
      const sort = [ItemSort.make({ id: "sku", desc: false })]
      const bySku = yield* pageOf(ItemQueryParams.make({ ...query, search, sort }))
      expect(skus(relevance)).toEqual(["ABC-0002", "ABC-0001"])
      expect(skus(bySku)).toEqual(["ABC-0001", "ABC-0002"])
    })
  )

  it.effect.each([47, 48, 199, maxSearch])(
    "answers a search of one word of %s letters the items do not hold with no items, never a failure",
    Effect.fnUntraced(function* (n): Effect.fn.Return<void, Forbidden | StorageUnavailable, ItemsNeeds> {
      const page = yield* pageOf(ItemQueryParams.make({ ...query, search: Str.repeat(n)("q") }))
      expect([skus(page), page.total]).toEqual([[], 0])
    })
  )

  it.effect(
    "answers a search of the longest length, a word the items hold beside a long one they do not, with no items",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Forbidden | StorageUnavailable, ItemsNeeds> {
      const search = `bracket ${Str.repeat(maxSearch - 8)("q")}`
      const page = yield* pageOf(ItemQueryParams.make({ ...query, search }))
      expect([search.length, page.total]).toEqual([maxSearch, 0])
    })
  )

  it.effect.each(["bracket st", "st bracket"])(
    "requires both the indexed and short word in %s",
    Effect.fnUntraced(function* (search): Effect.fn.Return<void, Forbidden | StorageUnavailable, ItemsNeeds> {
      const page = yield* pageOf(ItemQueryParams.make({ ...query, search }))
      expect([skus(page), page.total]).toEqual([["ABC-0002"], 1])
    })
  )

  it.effect(
    "requires a search hit and at least one filter in an OR group",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemsNeeds> {
      const page = yield* pageOf(
        ItemQueryParams.make({
          ...query,
          perPage: 1,
          joinOperator: "or",
          search: "oak",
          filters: [
            ItemFilter.make({ id: "category", variant: "select", operator: "eq", value: "components" }),
            ItemFilter.make({ id: "uom", variant: "select", operator: "eq", value: "BX" })
          ]
        })
      )
      expect([skus(page), page.total, page.pageCount]).toEqual([["ABC-0001"], 1, 1])
    })
  )

  it.effect(
    "uses inclusive ranges, leaves blank ends open and discards a malformed range",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemsNeeds> {
      const cases = [
        { value: ["5", "10"], expected: ["ABC-0002", "ABC-0003"] },
        { value: ["", "5"], expected: ["ABC-0001", "ABC-0002"] },
        { value: ["10", ""], expected: ["ABC-0003", "ABC-0004"] },
        { value: [" ", ""], expected: ["ABC-0001", "ABC-0002", "ABC-0003", "ABC-0004"] },
        { value: ["5", "wrong"], expected: ["ABC-0001", "ABC-0002", "ABC-0003", "ABC-0004"] }
      ]
      yield* Effect.forEach(
        cases,
        ({ value, expected }) =>
          pageOf(
            ItemQueryParams.make({
              ...query,
              filters: [ItemFilter.make({ id: "unitCost", variant: "number", operator: "isBetween", value })]
            })
          ).pipe(Effect.map((page) => expect([skus(page), page.total]).toEqual([expected, expected.length]))),
        {
          concurrency: 1,
          discard: true
        }
      )
    })
  )

  it.effect(
    "matches a literal percent and includes missing descriptions in the negative filter",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemsNeeds> {
      const filter = { id: "description", variant: "text", value: "50%" } as const
      const contains = yield* pageOf(
        ItemQueryParams.make({
          ...query,
          filters: [ItemFilter.make({ ...filter, operator: "iLike" })]
        })
      )
      const excludes = yield* pageOf(
        ItemQueryParams.make({
          ...query,
          filters: [ItemFilter.make({ ...filter, operator: "notILike" })]
        })
      )
      expect(skus(contains)).toEqual(["ABC-0001"])
      expect(skus(excludes)).toEqual(["ABC-0002", "ABC-0003", "ABC-0004"])
    })
  )

  it.effect(
    "compares a filter text of 200 characters, longer than any LIKE pattern the database takes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemsNeeds> {
      const filter = { id: "description", variant: "text", value: Str.repeat(200)("q") } as const
      const contains = yield* pageOf(
        ItemQueryParams.make({ ...query, filters: [ItemFilter.make({ ...filter, operator: "iLike" })] })
      )
      const excludes = yield* pageOf(
        ItemQueryParams.make({ ...query, filters: [ItemFilter.make({ ...filter, operator: "notILike" })] })
      )
      const upper = yield* pageOf(
        ItemQueryParams.make({
          ...query,
          filters: [ItemFilter.make({ id: "description", variant: "text", operator: "iLike", value: "BRACKET KITS" })]
        })
      )
      expect([skus(contains), excludes.total, skus(upper)]).toEqual([[], 4, ["ABC-0001"]])
    })
  )

  it.effect(
    "keeps incomplete operands distinct from valid empty checks, flags and typed numbers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemsNeeds> {
      const all = ["ABC-0001", "ABC-0002", "ABC-0003", "ABC-0004"]
      const cases: ReadonlyArray<{ readonly filter: ItemFilter.Encoded; readonly expected: ReadonlyArray<string> }> = [
        {
          filter: { id: "description", variant: "text", operator: "ne", value: "Fits 50% offcuts and bracket kits" },
          expected: ["ABC-0002", "ABC-0003", "ABC-0004"]
        },
        {
          filter: { id: "category", variant: "select", operator: "notInArray", value: ["components"] },
          expected: ["ABC-0003", "ABC-0004"]
        },
        {
          filter: { id: "lotTracked", variant: "select", operator: "notInArray", value: ["true"] },
          expected: ["ABC-0001", "ABC-0002", "ABC-0003"]
        },
        {
          filter: { id: "unitCost", variant: "text", operator: "gt", value: "5" },
          expected: ["ABC-0003", "ABC-0004"]
        },
        {
          filter: { id: "unitCost", variant: "number", operator: "ne", value: "5" },
          expected: ["ABC-0001", "ABC-0003", "ABC-0004"]
        },
        { filter: { id: "unitCost", variant: "number", operator: "lt", value: "5" }, expected: ["ABC-0001"] },
        {
          filter: { id: "unitCost", variant: "number", operator: "lte", value: "5" },
          expected: ["ABC-0001", "ABC-0002"]
        },
        {
          filter: { id: "unitCost", variant: "number", operator: "gte", value: "5" },
          expected: ["ABC-0002", "ABC-0003", "ABC-0004"]
        },
        { filter: { id: "description", variant: "text", operator: "eq", value: "" }, expected: all },
        { filter: { id: "description", variant: "text", operator: "eq", value: " " }, expected: [] },
        {
          filter: { id: "description", variant: "text", operator: "eq", value: ["Fits 50% offcuts and bracket kits"] },
          expected: all
        },
        {
          filter: { id: "description", variant: "text", operator: "isEmpty", value: ["ignored"] },
          expected: ["ABC-0003"]
        },
        { filter: { id: "category", variant: "select", operator: "inArray", value: [] }, expected: all },
        { filter: { id: "category", variant: "select", operator: "inArray", value: [""] }, expected: [] },
        { filter: { id: "category", variant: "select", operator: "inArray", value: "components" }, expected: all },
        { filter: { id: "isActive", variant: "select", operator: "eq", value: "false" }, expected: ["ABC-0003"] },
        {
          filter: { id: "isActive", variant: "select", operator: "inArray", value: ["TRUE", "true", "true"] },
          expected: ["ABC-0001", "ABC-0002", "ABC-0004"]
        },
        { filter: { id: "isActive", variant: "select", operator: "eq", value: "TRUE" }, expected: all },
        { filter: { id: "lotTracked", variant: "select", operator: "eq", value: "true" }, expected: ["ABC-0004"] },
        {
          filter: { id: "lotTracked", variant: "select", operator: "inArray", value: ["TRUE", "unknown"] },
          expected: all
        },
        {
          filter: { id: "unitCost", variant: "number", operator: "gt", value: " $4 " },
          expected: ["ABC-0002", "ABC-0003", "ABC-0004"]
        },
        { filter: { id: "unitCost", variant: "number", operator: "eq", value: "12." }, expected: ["ABC-0004"] },
        { filter: { id: "unitCost", variant: "number", operator: "eq", value: "    " }, expected: all },
        { filter: { id: "unitCost", variant: "number", operator: "gt", value: "1000000000000" }, expected: all },
        { filter: { id: "unitCost", variant: "number", operator: "eq", value: "12.00000" }, expected: all },
        {
          filter: { id: "quantityOnHand", variant: "number", operator: "gt", value: ".5" },
          expected: ["ABC-0002", "ABC-0003", "ABC-0004"]
        }
      ]
      yield* Effect.forEach(
        cases,
        ({ filter, expected }) =>
          pageOf(ItemQueryParams.make({ ...query, filters: [ItemFilter.make(filter)] })).pipe(
            Effect.map((page) =>
              expect([skus(page), page.total], `${filter.id} / ${filter.operator} / ${filter.value}`).toEqual([
                expected,
                expected.length
              ])
            )
          ),
        { concurrency: 1, discard: true }
      )
    })
  )

  it.effect(
    "sorts names without regard to case",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemsNeeds> {
      const sort = [ItemSort.make({ id: "name", desc: false })]
      const page = yield* pageOf(ItemQueryParams.make({ ...query, sort }))
      expect(skus(page)).toEqual(["ABC-0003", "ABC-0001", "ABC-0002", "ABC-0004"])
    })
  )

  it.effect(
    "sorts cost numerically and puts missing values last with stable ties across pages",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemsNeeds> {
      const cost = yield* pageOf(
        ItemQueryParams.make({
          ...query,
          sort: [ItemSort.make({ id: "unitCost", desc: true })]
        })
      )
      expect(skus(cost)).toEqual(["ABC-0004", "ABC-0003", "ABC-0002", "ABC-0001"])
      const orders = [
        { desc: false, expected: ["ABC-0001", "ABC-0002", "ABC-0004", "ABC-0003"] },
        { desc: true, expected: ["ABC-0004", "ABC-0002", "ABC-0001", "ABC-0003"] }
      ]
      yield* Effect.forEach(
        orders,
        Effect.fnUntraced(function* ({
          desc,
          expected
        }: {
          readonly desc: boolean
          readonly expected: ReadonlyArray<string>
        }): Effect.fn.Return<void, StorageUnavailable, ItemPages> {
          const sort = [ItemSort.make({ id: "reorderPoint", desc })]
          const all = yield* pageOf(ItemQueryParams.make({ ...query, sort }))
          expect(skus(all)).toEqual(expected)
          const pages = yield* Effect.forEach(
            [1, 2, 3, 4],
            (page) => pageOf(ItemQueryParams.make({ ...query, sort, page, perPage: 1 })),
            { concurrency: 1 }
          )
          expect(A.flatMap(pages, skus)).toEqual(expected)
        }),
        { concurrency: 1, discard: true }
      )
    })
  )

  it.effect(
    "counts each facet bucket and reads numeric ranges and empty ranges",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ItemsNeeds> {
      const pages = yield* ItemPages
      const stored = yield* pages.facets(editor.organizationId)
      expect(stored).toEqual({
        total: 4,
        category: [
          { value: "Components", count: 2 },
          { value: "Supplies", count: 2 }
        ],
        uom: [
          { value: "BX", count: 1 },
          { value: "EA", count: 3 }
        ],
        isActive: [
          { value: "true", count: 3 },
          { value: "false", count: 1 }
        ],
        lotTracked: [
          { value: "true", count: 1 },
          { value: "false", count: 3 }
        ],
        unitCost: { min: O.some(2), max: O.some(12) },
        quantityOnHand: { min: O.some(0), max: O.some(17) }
      })
      const empty = yield* pages.facets(OrganizationId.make("org_northline"))
      expect(empty).toEqual({
        total: 0,
        category: [],
        uom: [],
        isActive: [],
        lotTracked: [],
        unitCost: { min: O.none(), max: O.none() },
        quantityOnHand: { min: O.none(), max: O.none() }
      })
    })
  )

  it.effect(
    "writes one activity for a successful edit, identical retry and conflicting stale edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ItemsNeeds | Editor | SqlClient.SqlClient
    > {
      const items = yield* Editor
      const sql = yield* SqlClient.SqlClient
      const listed = yield* storedItems()
      const original = yield* Effect.fromOption(A.findFirst(listed, (item) => item.sku === "ABC-0002"))
      const open = yield* items.current(original.sku).pipe(Effect.orDie)
      const payload = ItemEdit.make(Struct.assign(original, { name: "Steel Bracket, checked" }))
      const edited = yield* items.save(payload).pipe(Effect.orDie)
      const retry = yield* items.send({ edit: payload, expect: open.version }).pipe(Effect.orDie)
      const stale = yield* items
        .send({ edit: ItemEdit.make(Struct.assign(payload, { name: "Stale edit" })), expect: open.version })
        .pipe(Effect.flip, Effect.orDie)
      expect(edited.revision).toBe(original.revision + 1)
      expect(edited.name).toBe(payload.name)
      expect(retry).toEqual(edited)
      assertTrue(ItemChanged.is(stale), "the conflicting revision must return ItemChanged")
      expect(stale.version).toBe(edited.version)
      const final = yield* storedItems()
      const stored = yield* Effect.fromOption(A.findFirst(final, (item) => item.id === original.id))
      expect([stored.name, stored.revision]).toEqual([edited.name, edited.revision])
      const activity =
        yield* sql`SELECT actorId, detail, json_extract(fact, '$.sku') AS sku, json_extract(fact, '$.name') AS name FROM activity WHERE organizationId = ${editor.organizationId}
       AND action = 'ItemEdited'`
      expect(activity).toEqual([{ actorId: editor.id, detail: "", sku: "ABC-0002", name: "Steel Bracket, checked" }])
    })
  )
  it.effect(
    "refuses an edit captured before its creating import was taken back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ItemsNeeds | Editor | SqlClient.SqlClient | SecureRandom.SecureRandom
    > {
      const imports = yield* ImportStore
      const items = yield* Editor
      const sql = yield* SqlClient.SqlClient
      const draft = yield* startDraft
      const id = ItemId.make("00000000-0000-4000-8000-000000000005")
      const fields = ItemFields.make(Struct.assign(item, { sku: "ABC-0005" }))
      const batch = yield* confirm({
        draft,
        itemIds: [id],
        rows: [
          PlannedRow.cases.Ready.make({
            rowNumber: 2,
            part: 0,
            sku: fields.sku,
            name: fields.name,
            item: fields,
            changes: []
          })
        ]
      })
      const listed = yield* storedItems()
      const target = yield* Effect.fromOption(A.findFirst(listed, (item) => item.id === id))
      const payload = ItemEdit.make(Struct.assign(target, { name: "Edit from an open tab" }))
      yield* items.follow
      const open = yield* items.current(payload.sku).pipe(Effect.orDie)
      const line = yield* audit("Took back an import")
      const taken = yield* imports.takeBack(
        TakeBackWrite.make({
          line: "WithTheWrite",
          draft,
          fileName: head.fileName,
          takeBack: line.id,
          confirms: [batch],
          audit: line
        })
      )
      expect(taken).toEqual(TookBack.cases.TookBack.make({}))
      yield* items.remove({ row: open, importId: draft, createdById: editor.id })
      const refused = yield* items.send({ edit: payload, expect: open.version }).pipe(Effect.flip, Effect.orDie)
      assertTrue(ItemNotFound.is(refused), "the removed item must return ItemNotFound")
      const after = yield* storedItems()
      assertNone(A.findFirst(after, (item) => item.id === id))
      const edits =
        yield* sql`SELECT json_extract(fact, '$.sku') AS sku, json_extract(fact, '$.name') AS name FROM activity WHERE organizationId = ${editor.organizationId}
        AND action = 'ItemEdited' AND json_extract(fact, '$.sku') = 'ABC-0005'`
      expect(edits).toEqual([])
    })
  )
  it.effect(
    "stores an aisle label an edit gives, reads it back, clears it to NULL, and leaves other items without one",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | SqlError.SqlError | StorageUnavailable,
      ItemsNeeds | Editor | SqlClient.SqlClient
    > {
      const items = yield* Editor
      const sql = yield* SqlClient.SqlClient
      const listed = yield* storedItems()
      const target = yield* Effect.fromOption(A.findFirst(listed, (item) => item.sku === "ABC-0004"))
      // An item the import created has no aisle label.
      assertNone(target.aisleLabel)
      const labelled = yield* items
        .save(ItemEdit.make(Struct.assign(target, { aisleLabel: O.some("Aisle 12, bay 4") })))
        .pipe(Effect.orDie)
      assertSome(labelled.aisleLabel, "Aisle 12, bay 4")
      // Read again from D1, as a reload does.
      const relisted = yield* storedItems()
      const reread = yield* Effect.fromOption(A.findFirst(relisted, (item) => item.id === target.id))
      assertSome(reread.aisleLabel, "Aisle 12, bay 4")
      const cleared = yield* items
        .save(ItemEdit.make(Struct.assign(labelled, { aisleLabel: O.none() })))
        .pipe(Effect.orDie)
      assertNone(cleared.aisleLabel)
      const stored =
        yield* sql`SELECT sku, aisleLabel FROM item WHERE organizationId = ${editor.organizationId} AND sku IN ('ABC-0003', 'ABC-0004') ORDER BY sku`
      expect(stored).toEqual([
        { sku: "ABC-0003", aisleLabel: null },
        { sku: "ABC-0004", aisleLabel: null }
      ])
    })
  )
})
