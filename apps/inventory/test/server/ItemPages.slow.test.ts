/**
 * The Items page's reads of the model's item rows on fresh local D1, held to their memory twin: 120 items written to
 * both by `ItemRowStore`, then the same questions asked of each. A cost filter that 45 of them pass, sorted by name,
 * three pages of 20; the facets; and the walk by SKU. Each answer agrees row for row, in the same order, with the same
 * total and page count. The creator is left out of the comparison: D1 names them from the member record, which the
 * twin does not have, so it gives the member's id.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { UnknownValue } from "@beep/schema/Wire"

import type { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { ItemPagesD1 } from "@inventory/catalog-host/ItemPagesD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"

const organizationId = OrganizationId.make("org_prairie")
const importId = ImportId.make("00000000-0000-4000-8000-000000000001")
const at = DateTime.makeUnsafe("2026-12-15T00:00:00Z")

/** The number in three digits, as the SKUs and names spell it. */
const threeDigits = (n: number): string => Str.padStart(`${n}`, 3, "0")

/**
 * The n-th of the 120 items: SKU `PRT-0nnn`, costing n dollars, named in an order unlike its SKU's (37 and 120 share
 * no factor, so every name is used once).
 */
const createdItem = (n: number): ItemRowWrite => {
  const sku = `PRT-0${threeDigits(n)}`
  const fields: ItemFields.Encoded = {
    sku,
    name: `Part ${threeDigits(((n * 37) % 120) + 1)}`,
    description: null,
    category: "Components",
    uom: n % 3 === 0 ? "BX" : "EA",
    unitCost: `${n}.00`,
    quantityOnHand: n,
    reorderPoint: null,
    stocking: { kind: "Active" },
    lotTracked: n % 2 === 0,
    tags: [],
    firstReceivedOn: null,
    dimensions: null,
    vendors: []
  }
  const item = `${organizationId}/${sku}`
  return ItemRowWrite.cases.Created.make({
    place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
    at,
    row: ItemRow.make({
      item,
      organizationId,
      createdBy: "mem_dana",
      importId,
      confirm: "confirm-1",
      row: n + 1,
      part: 0,
      fields: Effect.runSync(UnknownValue.FromJson.encodeEffect(fields)),
      version: `confirm-1/${n + 1}/0`
    })
  })
}

/** Page `page` of 20, sorted by name, of the items that cost more than 75 dollars: 45 of the 120. */
const costlyByName = (page: number): ItemQuery =>
  ItemQuery.make({
    page,
    perPage: 20,
    sorting: [ItemSort.make({ id: "name", desc: false })],
    filters: [ItemFilter.make({ id: "unitCost", value: "75", variant: "number", operator: "gt" })],
    joinOperator: "and",
    search: ""
  })

/** An item as both stores must agree on it: everything but who created it, which only D1 names. */
const shared = (item: StoredItem) => Struct.omit(item, ["createdBy"])

const pageOf = (page: ItemPage) => ({ data: A.map(page.data, shared), total: page.total, pageCount: page.pageCount })

const pagesDatabase = Layer.mergeAll(ItemPagesD1, ItemRowStoreD1).pipe(Layer.provideMerge(TestDatabase))

layer(pagesDatabase, { timeout: "60 seconds" })("the Items page's reads of the model's rows on D1", (it) => {
  it.effect(
    "answer the same rows, in the same order, with the same totals, as the twin in memory",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      Layer.Success<typeof pagesDatabase> | Scope.Scope
    > {
      const d1 = { rows: yield* ItemRowStore, pages: yield* ItemPages }
      const memory = yield* Layer.build(itemRowsMemory)
      const twin = { rows: Context.get(memory, ItemRowStore), pages: Context.get(memory, ItemPages) }
      const writes = A.map(A.range(1, 120), createdItem)
      yield* d1.rows.write(writes, organizationId)
      yield* twin.rows.write(writes, organizationId)

      for (const page of [1, 2, 3]) {
        const onD1 = yield* d1.pages.page({ organizationId, query: costlyByName(page) })
        const inMemory = yield* twin.pages.page({ organizationId, query: costlyByName(page) })
        for (const item of onD1.data) {
          expect(item.version).toBe(`confirm-1/${item.quantityOnHand + 1}/0`)
        }
        expect(pageOf(onD1), `page ${page}`).toEqual(pageOf(inMemory))
        expect([onD1.total, onD1.pageCount], `page ${page}`).toEqual([45, 3])
      }
      const first = yield* d1.pages.page({ organizationId, query: costlyByName(1) })
      expect(A.map(first.data, (item) => item.name)).toEqual(
        A.sort(
          A.map(first.data, (item) => item.name),
          Str.Order
        )
      )
      // D1 names the creator from the member record; the twin, which has none, by the id the row holds.
      const twinFirst = yield* twin.pages.page({ organizationId, query: costlyByName(1) })
      expect(A.map(A.take(first.data, 1), (item) => item.createdBy)).toEqual(["Dana Whitfield"])
      expect(A.map(A.take(twinFirst.data, 1), (item) => item.createdBy)).toEqual(["mem_dana"])

      const facetsOnD1 = yield* d1.pages.facets(organizationId)
      const facetsInMemory = yield* twin.pages.facets(organizationId)
      // Field by field, so a difference names the facet it is in.
      expect(facetsOnD1.total, "facets: total").toEqual(facetsInMemory.total)
      expect(facetsOnD1.category, "facets: category").toEqual(facetsInMemory.category)
      expect(facetsOnD1.uom, "facets: uom").toEqual(facetsInMemory.uom)
      expect(facetsOnD1.isActive, "facets: isActive").toEqual(facetsInMemory.isActive)
      expect(facetsOnD1.lotTracked, "facets: lotTracked").toEqual(facetsInMemory.lotTracked)
      expect(facetsOnD1.quantityOnHand, "facets: quantityOnHand").toEqual(facetsInMemory.quantityOnHand)
      expect(facetsOnD1.unitCost, "facets: unitCost").toEqual(facetsInMemory.unitCost)
      // A flag's values come "true" first on both, as the Items table offers them.
      expect(A.map(facetsOnD1.lotTracked, (facet) => facet.value)).toEqual(["true", "false"])
      expect(facetsOnD1.total).toBe(120)

      const walk = { organizationId, after: O.some("PRT-0050"), take: 30 }
      const bySkuOnD1 = yield* d1.pages.bySku(walk)
      const bySkuInMemory = yield* twin.pages.bySku(walk)
      expect(A.map(bySkuOnD1, shared)).toEqual(A.map(bySkuInMemory, shared))
      expect(A.map(A.take(bySkuOnD1, 2), (item) => item.sku)).toEqual(["PRT-0051", "PRT-0052"])
    })
  )
})
