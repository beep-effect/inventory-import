/**
 * The import's numbers say only what can be (decision 2026-12-01, import counts are natural numbers that add up):
 * counts are never negative, a fixed value sits in a written row, a range over one item has one end, and a take-back's
 * named lists are no longer than their totals. A response that breaks one is refused.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { OpenImports, PastImports } from "@inventory/catalog-contract/Import/Import.read"
import type { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { ItemFacets, ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Instant } from "@inventory/kernel/Text"

const at = "2026-01-05T00:00:00.000Z"
const confirm = "6f1c8f3e-2b7a-4c1d-9e8f-0a1b2c3d4e5f"

/**
 * A result of one created row and two updated ones, as the wire carries it, with the fixed counts given: three rows
 * written, so at most three can have been fixed. Built valid and encoded, then given the counts under test.
 */
const resultWith = Effect.fnUntraced(function* (fixed: {
  readonly rows: number
  readonly cells: number
}): Effect.fn.Return<ImportResult.Encoded, S.SchemaError> {
  const row = { rowNumber: 1, part: O.none<number>(), sku: "AB-3", name: "Bolts" }
  const importedAt = yield* S.decodeEffect(Instant)(at)
  const result = ImportResult.make({
    importedBy: "Stock editor",
    importedAt,
    created: 1,
    updated: 2,
    already: 0,
    notImported: 0,
    takenBack: 0,
    fixed: { rows: 1, cells: 1 },
    rows: [RowOutcome.cases.Created.make(row), ...A.replicate(RowOutcome.cases.Updated.make(row), 2)]
  })
  const wire = yield* S.encodeEffect(ImportResult)(result)
  return { ...wire, fixed }
})

/** A confirm event as the wire carries it, built valid and encoded, then given the count of items created. */
const confirmedWith = Effect.fnUntraced(function* (
  created: number
): Effect.fn.Return<ImportEvent.Confirmed.Encoded, S.SchemaError> {
  const batchId = yield* S.decodeEffect(ConfirmId)(confirm)
  const confirmedAt = yield* S.decodeEffect(Instant)(at)
  const event = ImportEvent.cases.Confirmed.make({
    batchId,
    by: "Marcus Oyelaran",
    at: confirmedAt,
    created: 1,
    updated: 0,
    already: 0,
    notImported: 0
  })
  const wire = yield* S.encodeEffect(ImportEvent.cases.Confirmed)(event)
  return { ...wire, created }
})

describe("an import's result", () => {
  it.effect(
    "reads fixed values in rows that were written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = yield* resultWith({ rows: 3, cells: 5 })
      const result = yield* S.decodeEffect(ImportResult)(wire)
      expect(result.fixed).toStrictEqual({ rows: 3, cells: 5 })
    })
  )
})

const pastImport: PastImport.Encoded = {
  id: confirm,
  fileName: "items.csv",
  rowCount: 200,
  status: "Imported",
  confirmedByName: "Marcus Oyelaran",
  confirmedAt: at,
  items: 155,
  notImported: 45
}

const facetsOfOne = (ends: {
  readonly quantity: readonly [number, number]
  readonly cost: readonly [number, number]
}) =>
  ({
    total: 1,
    category: [{ value: "components", count: 1 }],
    uom: [{ value: "EA", count: 1 }],
    isActive: [{ value: "true", count: 1 }],
    lotTracked: [{ value: "false", count: 1 }],
    quantityOnHand: { min: ends.quantity[0], max: ends.quantity[1] },
    unitCost: { min: ends.cost[0], max: ends.cost[1] }
  }) satisfies ItemFacets.Encoded

const changed = (sku: string): ChangedItem.Encoded => ({ sku, name: "Bolt", changedBy: null, changedAt: null })

const takeBack: TakeBackState.Encoded = {
  confirms: [confirm],
  removable: 3,
  restorable: 0,
  changed: [changed("SHH-9574")],
  changedCount: 1,
  kept: [],
  keptCount: 0
}

describe("the import's counts", () => {
  it.effect(
    "read a range over one item with one end, and a take-back whose lists are within their totals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const facets = yield* S.decodeEffect(ItemFacets)(facetsOfOne({ quantity: [17, 17], cost: [1.25, 1.25] }))
      expect(facets.total).toBe(1)
      const state = yield* S.decodeEffect(TakeBackState)(takeBack)
      expect(state.changedCount).toBe(1)
    })
  )

  it.effect.each([
    {
      refused: "values fixed in no row",
      decode: Effect.flatMap(resultWith({ rows: 0, cells: 1 }), S.decodeEffect(ImportResult))
    },
    {
      refused: "more rows fixed than were written",
      decode: Effect.flatMap(resultWith({ rows: 4, cells: 4 }), S.decodeEffect(ImportResult))
    },
    {
      refused: "a negative row count of a past import",
      decode: S.decodeEffect(PastImport)({ ...pastImport, rowCount: -1 })
    },
    { refused: "a negative count of items imported", decode: S.decodeEffect(PastImport)({ ...pastImport, items: -1 }) },
    {
      refused: "a negative count of older past imports",
      decode: S.decodeEffect(PastImports)({ imports: [pastImport], older: -1 })
    },
    {
      refused: "a negative count of older open imports",
      decode: S.decodeEffect(OpenImports)({ views: [], older: -1 })
    },
    {
      refused: "a confirm that created a negative number of items",
      decode: Effect.flatMap(confirmedWith(-1), S.decodeEffect(ImportEvent))
    },
    { refused: "a negative page count", decode: S.decodeEffect(ItemPage)({ data: [], pageCount: -1, total: 0 }) },
    { refused: "a negative total of items", decode: S.decodeEffect(ItemPage)({ data: [], pageCount: 0, total: -1 }) },
    {
      refused: "a quantity range over one item with two ends",
      decode: S.decodeEffect(ItemFacets)(facetsOfOne({ quantity: [0, 17], cost: [1.25, 1.25] }))
    },
    {
      refused: "a cost range over one item with two ends",
      decode: S.decodeEffect(ItemFacets)(facetsOfOne({ quantity: [17, 17], cost: [1.25, 3] }))
    },
    {
      refused: "a changed item named with a total of none",
      decode: S.decodeEffect(TakeBackState)({ ...takeBack, changedCount: 0 })
    },
    {
      refused: "a kept item named with a total of none",
      decode: S.decodeEffect(TakeBackState)({ ...takeBack, kept: [changed("SHH-9574")], keptCount: 0 })
    },
    {
      refused: "21 changed items named, over the 20 a view lists",
      decode: S.decodeEffect(TakeBackState)({
        ...takeBack,
        changed: A.makeBy(21, (n) => changed(`SHH-${String(1000 + n)}`)),
        changedCount: 30
      })
    },
    {
      refused: "a negative number of removable items",
      decode: S.decodeEffect(TakeBackState)({ ...takeBack, removable: -1 })
    }
  ])("refuses $refused", ({ decode }: { readonly decode: Effect.Effect<object, S.SchemaError> }) => Effect.flip(decode))
})
