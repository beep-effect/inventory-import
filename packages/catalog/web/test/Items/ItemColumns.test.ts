/**
 * The Items table's columns against the filters' answer. A save that changes a category, a unit or a count changes
 * the answer, and the filters must offer the new values; but every cell, heading and pencil must stay the very same
 * component, or React would draw each anew and an open row editor would close under the person. The columns are read
 * as the table reads them: through `applyColumnConfig` with the page's own config, which is what the Filter menu's
 * controls are given; the two toolbar filters read `quickFilterOptions`.
 * On the test's clock: the filters' stand-in (the catalog model's `ItemFacets`) answers at once, and `settle` lets
 * the answer reach the columns.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import { vi } from "vitest"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemFacets, ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { itemColumnsOf, itemFacets, quickFilterOptions } from "@inventory/catalog-web/Items/ItemColumns.atoms"
import { editItemOf } from "@inventory/catalog-web/Items/ItemEditor.atoms"
import { itemsTable } from "@inventory/catalog-web/Items/ItemsTable.data"
import { ItemSave } from "@inventory/catalog-web/Items/values/ItemSave.value"
import { settle } from "@inventory/client/TestWorld"
import { applyColumnConfig } from "@inventory/ui/components/data-table/data-table-config"
import type { UseDataTableProps } from "@inventory/ui/hooks/use-data-table"

import { emptyFacets, itemsModelStart, itemsModelWith, registryOnTestClock, registryStart } from "../support/catalog.ts"
import { receipt, save } from "../support/itemSave.ts"

// The page's module asks how wide the window is when it is first read, and its toasts want a document: a desk-wide
// page with no sidebar cookie, and toasts that say nothing.
vi.hoisted(() => {
  Object.assign(globalThis, {
    document: { cookie: "" },
    window: {
      innerWidth: 1440,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      location: { pathname: "/items", search: "" }
    }
  })
})
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(() => "1", { dismiss: () => undefined, success: () => "1", error: () => "1" }),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))

const listed = (values: ReadonlyArray<readonly [string, number]>) =>
  A.map(values, ([value, count]) => ({ value, count }))

/** A filters' answer with these categories; the rest is what an empty organization has. */
const facets: {
  (cost: readonly [number, number]): (categories: ReadonlyArray<readonly [string, number]>) => ItemFacets
  (categories: ReadonlyArray<readonly [string, number]>, cost: readonly [number, number]): ItemFacets
} = dual(2, (categories: ReadonlyArray<readonly [string, number]>, cost: readonly [number, number]): ItemFacets => {
  const total = A.reduce(categories, 0, (sum, [, count]) => sum + count)
  if (total === 0) return emptyFacets
  return ItemFacets.make({
    ...emptyFacets,
    total,
    category: listed(categories),
    uom: listed([["EA", total]]),
    isActive: listed([["true", total]]),
    lotTracked: listed([["false", total]]),
    unitCost: { min: O.some(cost[0]), max: O.some(cost[1]) },
    quantityOnHand: { min: O.some(1), max: O.some(1) }
  })
})

describe("the Items table's columns", () => {
  it.effect(
    "keep every cell and heading when the filters' answer differs, and the filters offer the new values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      let answer = facets([["Components", 2]], [1.2, 9.6])
      const waits: Array<unknown> = []
      let behind = false
      const model = yield* itemsModelWith({
        ...itemsModelStart,
        edit: () => Effect.succeed(receipt),
        page: () => Effect.succeed(ModelItemPage.make({ data: [save.base], total: 1, pageCount: 1 })),
        facets: (_input, options) =>
          Effect.suspend(() => {
            waits.push(options?.atLeast)
            return behind
              ? Effect.fail(
                  Domain.ConsistencyTimeout.make({
                    stream: receipt.stream,
                    version: receipt.version,
                    view: "ItemRows",
                    key: save.base.id
                  })
                )
              : Effect.succeed(answer)
          })
      })
      const registry = yield* registryOnTestClock({ ...registryStart, endpoints: {}, model: O.some(model) })
      registry.mount(itemFacets)
      registry.mount(itemColumnsOf(true))
      registry.mount(quickFilterOptions)
      yield* settle
      // What the table holds: the page's columns as `useDataTable` takes them.
      const taken = () => {
        const columns: UseDataTableProps<StoredItem>["columns"] = registry.get(itemColumnsOf(true))
        return A.map(columns, (column) => applyColumnConfig(column, itemsTable.columns))
      }
      const before = taken()
      const selected = (columns: typeof before) => {
        const column = (id: string) => A.findFirst(columns, (candidate) => candidate.id === id).pipe(Effect.fromOption)
        return Effect.all(
          { category: column("category"), unitCost: column("unitCost"), edit: column("edit") },
          { concurrency: 1 }
        )
      }
      const initial = yield* selected(before)
      expect(registry.get(quickFilterOptions)).toEqual({
        category: [{ label: "components", value: "components", count: 2 }],
        uom: [{ label: "EA", value: "EA", count: 2 }]
      })
      expect([initial.category.enableColumnFilter, initial.category.meta?.variant]).toEqual([true, "select"])
      expect(initial.category.meta).toMatchObject({
        options: [{ label: "components", value: "components", count: 2 }]
      })
      expect(initial.unitCost.meta).toMatchObject({ min: 1, max: 10 })

      // Asked again with the same answer: the very same columns.
      const held = registry.get(itemColumnsOf(true))
      registry.refresh(itemFacets)
      yield* settle
      expect(registry.get(itemColumnsOf(true))).toBe(held)

      // A save moved an item to a new category and raised the highest cost: the filters are asked again.
      answer = facets(
        [
          ["Components", 1],
          ["Packaging", 1]
        ],
        [1.2, 41.5]
      )
      behind = true
      const edit = ItemEdit.make(
        Struct.assign(save.edit, { category: "Packaging" as const, unitCost: BigDecimal.make(415n, 1) })
      )
      registry.mount(editItemOf(save.base.id))
      registry.set(editItemOf(save.base.id), ItemSave.make(Struct.assign(save, { edit })))
      yield* settle
      expect(A.last(waits)).toEqual(O.some(receipt.commits))
      expect(registry.get(itemColumnsOf(true))).toBe(held)
      behind = false
      yield* TestClock.adjust("400 millis")
      yield* settle
      expect(A.last(waits)).toEqual(O.some(receipt.commits))
      const after = taken()
      const updated = yield* selected(after)
      expect(registry.get(quickFilterOptions).category).toEqual([
        { label: "components", value: "components", count: 1 },
        { label: "packaging", value: "packaging", count: 1 }
      ])
      expect(updated.category.meta).toMatchObject({
        options: [
          { label: "components", value: "components", count: 1 },
          { label: "packaging", value: "packaging", count: 1 }
        ]
      })
      expect(updated.unitCost.meta).toMatchObject({ min: 1, max: 42 })
      // What a cell is drawn with is the same component in every column, the pencil's too.
      expect(A.map(after, (now) => now.cell)).toEqual(A.map(before, (was) => was.cell))
      expect(A.map(after, (now) => now.header)).toEqual(A.map(before, (was) => was.header))
      expect(updated.edit.cell).toBe(initial.edit.cell)
    })
  )

  it.effect(
    "a viewer's have no pencil",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const model = yield* itemsModelWith({ ...itemsModelStart, facets: () => Effect.succeed(facets([], [0, 0])) })
      const registry = yield* registryOnTestClock({ ...registryStart, endpoints: {}, model: O.some(model) })
      registry.mount(itemFacets)
      registry.mount(itemColumnsOf(false))
      yield* settle
      expect(A.some(registry.get(itemColumnsOf(false)), (column) => column.id === "edit")).toBe(false)
    })
  )
})
