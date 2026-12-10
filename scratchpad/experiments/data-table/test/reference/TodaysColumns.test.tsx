/**
 * The reference tab's columns against the Items page's rules they carry: Added sorts by the time, never by its words,
 * and a phone card leaves off exactly the values the Derived table draws as blank, row by row over the messy sample.
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"

import { readerTags } from "@beep/locale/LocaleTag"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"

import { itemsTable } from "../../DataTable.data.tsx"
import { itemsDerived } from "../../ItemsDerived.data.ts"
import { todaysColumns } from "../../reference/TodaysColumns.data.tsx"
import { ScratchItemsApi, scratchItemsLayer } from "../../source/ScratchItems.layer.ts"
import { ItemSample } from "../../source/ScratchItems.query.ts"

// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const storedRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }))
)

const columnOf = (id: string) => O.getOrThrow(A.findFirst(todaysColumns, (column) => column.id === id))

layer(scratchItemsLayer)("today's Items columns on the reference tab", (it) => {
  it.effect(
    "sorts Added by the time: Jan 2 before Jan 10, though its words would put Jan 10 first",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | RpcClientError.RpcClientError,
      Internals | Scope.Scope
    > {
      const first = yield* storedRows.pipe(
        Effect.map(A.head),
        Effect.map(O.getOrThrow),
        Effect.flatMap(S.encodeEffect(StoredItem))
      )
      const addedOn = (createdAt: string) => S.decodeEffect(StoredItem)({ ...first, createdAt })
      const earlier = yield* addedOn("2026-01-02T09:00:00.000Z")
      const later = yield* addedOn("2026-01-10T08:00:00.000Z")
      const value = O.getOrThrow(columnOf("createdAt").value)
      expect(value(earlier) < value(later)).toBe(true)
    })
  )

  it.effect(
    "leaves off a card's line exactly where the Derived table draws the value as blank",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* storedRows
      const derived = Result.getOrThrow(itemsTable)
      const leftOff = A.flatMap(derived.columns, (column) =>
        A.map(rows, (row) => {
          const blank = Drawn.$is("Blank")(column.draw(itemsDerived.row(row), reading))
          const todays = O.match(
            A.findFirst(todaysColumns, (found) => found.id === column.property.name),
            {
              onNone: () => "no column",
              onSome: (found) => O.exists(O.fromUndefinedOr(found.blank), (blank) => blank(row))
            }
          )
          return { column: column.property.name, sku: row.sku, derived: blank, todays }
        })
      )
      expect(A.filter(leftOff, (found) => found.derived !== found.todays)).toEqual([])
      // The sample has items without each of the six optional values, so the comparison is not empty.
      expect(
        A.dedupe(
          A.map(
            A.filter(leftOff, (found) => found.derived),
            (found) => found.column
          )
        )
      ).toEqual(["reorderPoint", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors"])
    })
  )
})
