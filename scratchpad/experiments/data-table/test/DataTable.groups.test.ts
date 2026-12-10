/**
 * The groups of the messy sample's stored rows, through the held source as the screen asks for them, against the rule 9
 * oracle: Category then UoM with each group's count and subtotals, worked out apart from the engine (Python's Decimal
 * over the same stored rows), written here as they came out; and the group counts of First received, Qty on hand and
 * Active.
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"

import { readerTags } from "@beep/locale/LocaleTag"
import { GroupLevel } from "@beep/table-schema/Group"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import type { QueryRefused } from "@beep/table-schema/QueryRefused"
import { TableQuery } from "@beep/table-schema/TableQuery"
import { ColumnView, TableView } from "@beep/table-schema/TableView"
import type { Calculation, GroupNode, TableSummary } from "@beep/table-schema/Totals"
import { SummaryRequest, TotalValue } from "@beep/table-schema/Totals"

import { groupedValueText } from "@inventory/data-table/Group.rules"
import { TableSource } from "@inventory/data-table/TableSource.rules"
import { summaryRequestOf } from "@inventory/data-table/TotalChoice.rules"

import { itemsMetadata, itemsSearch, itemsTable, readableItemCodes } from "../DataTable.data.tsx"
import { itemsDerived } from "../ItemsDerived.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../source/ScratchItems.layer.ts"
import { ItemSample } from "../source/ScratchItems.query.ts"

const metadata = Result.getOrThrow(itemsMetadata)
const table = Result.getOrThrow(itemsTable)
const options = { locale: readerTags.english, search: itemsSearch, words: readableItemCodes }

const messyRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }).pipe(
    Stream.runCollect,
    Effect.map(A.map(itemsDerived.row))
  )
)

// A result as the oracle writes it.
const written = (result: TotalValue): string =>
  TotalValue.match(result, {
    Counted: ({ count, of }) => O.match(of, { onNone: () => `${count}`, onSome: (rows) => `${count} of ${rows}` }),
    Value: ({ value, unit }) =>
      `${
        BigDecimal.isBigDecimal(value)
          ? value.pipe(BigDecimal.normalize, BigDecimal.format)
          : DateTime.isDateTime(value)
            ? DateTime.formatIso(value)
            : `${value}`
      }${O.match(unit, { onNone: () => "", onSome: (found) => ` ${found}` })}`,
    NotSet: () => "NOT SET",
    MixedUnits: ({ units }) => `MIXED ${A.join(units, ",")}`,
    OutOfRange: () => "OUT OF RANGE",
    NotNumbers: () => "NOT NUMBERS"
  })

// A group as the oracle writes it: its key, its count, then each subtotal in the request's order.
interface Written {
  readonly key: string
  readonly count: number
  readonly subtotals: ReadonlyArray<string>
  readonly groups: ReadonlyArray<Written>
}

const writtenGroup = (group: GroupNode): Written => ({
  key: groupedValueText(group.key),
  count: group.count,
  subtotals: A.map(group.subtotals, (total) => written(total.result)),
  groups: A.map(group.groups, writtenGroup)
})

const leaf: {
  (count: number, subtotals: ReadonlyArray<string>): (key: string) => Written
  (key: string, count: number, subtotals: ReadonlyArray<string>): Written
} = dual(3, (key: string, count: number, subtotals: ReadonlyArray<string>): Written => ({
  key,
  count,
  subtotals,
  groups: []
}))

// The oracle's Category then UoM: Unit cost Sum, Qty on hand Sum (in the row's unit), First received Filled.
const oracleSums: ReadonlyArray<Written> = [
  {
    key: "Components",
    count: 29,
    subtotals: ["554.7511", "MIXED BX,EA", "24 of 29"],
    groups: [leaf("BX", 13, ["253.1856", "30135 BX", "11 of 13"]), leaf("EA", 16, ["301.5655", "39219 EA", "13 of 16"])]
  },
  {
    key: "FinishedGoods",
    count: 26,
    subtotals: ["11179.75", "61542 EA", "23 of 26"],
    groups: [leaf("EA", 26, ["11179.75", "61542 EA", "23 of 26"])]
  },
  {
    key: "Packaging",
    count: 28,
    subtotals: ["205.67", "MIXED BX,EA", "23 of 28"],
    groups: [leaf("BX", 18, ["124.41", "32837 BX", "15 of 18"]), leaf("EA", 10, ["81.26", "14941 EA", "8 of 10"])]
  },
  {
    key: "RawMaterials",
    count: 35,
    subtotals: ["7662.45", "MIXED KG,M", "30 of 35"],
    groups: [leaf("KG", 20, ["3808.95", "32687 KG", "19 of 20"]), leaf("M", 15, ["3853.5", "33705 M", "11 of 15"])]
  },
  {
    key: "Supplies",
    count: 37,
    subtotals: ["977.38", "MIXED L,BX,EA", "33 of 37"],
    groups: [
      leaf("BX", 13, ["330.29", "24452 BX", "10 of 13"]),
      leaf("EA", 11, ["297.34", "19900 EA", "10 of 11"]),
      leaf("L", 13, ["349.75", "8804 L", "13 of 13"])
    ]
  }
]

// The oracle's medians of Unit cost, Category then UoM.
const oracleMedians: ReadonlyArray<readonly [string, string, ReadonlyArray<readonly [string, string]>]> = [
  [
    "Components",
    "19.52",
    [
      ["BX", "19.52"],
      ["EA", "19.32775"]
    ]
  ],
  ["FinishedGoods", "354.185", [["EA", "354.185"]]],
  [
    "Packaging",
    "7.635",
    [
      ["BX", "7.23"],
      ["EA", "9.57"]
    ]
  ],
  [
    "RawMaterials",
    "273.39",
    [
      ["KG", "214.47"],
      ["M", "310.32"]
    ]
  ],
  [
    "Supplies",
    "24.21",
    [
      ["BX", "21.62"],
      ["EA", "25.71"],
      ["L", "27.11"]
    ]
  ]
]

// The oracle's averages of Unit cost, Category then UoM: the exact mean rounded half to even to the decimals a cost may
// hold (decision an-average-of-money-keeps-the-columns-decimals), by Python's Decimal with ROUND_HALF_EVEN.
const oracleAverages: ReadonlyArray<readonly [string, string, ReadonlyArray<readonly [string, string]>]> = [
  [
    "Components",
    "19.1293",
    [
      ["BX", "19.4758"],
      ["EA", "18.8478"]
    ]
  ],
  ["FinishedGoods", "429.9904", [["EA", "429.9904"]]],
  [
    "Packaging",
    "7.3454",
    [
      ["BX", "6.9117"],
      ["EA", "8.126"]
    ]
  ],
  [
    "RawMaterials",
    "218.9271",
    [
      ["KG", "190.4475"],
      ["M", "256.9"]
    ]
  ],
  [
    "Supplies",
    "26.4157",
    [
      ["BX", "25.4069"],
      ["EA", "27.0309"],
      ["L", "26.9038"]
    ]
  ]
]

const column: {
  (total: O.Option<Calculation>): (property: string) => ColumnView
  (property: string, total: O.Option<Calculation>): ColumnView
} = dual(2, (property: string, total: O.Option<Calculation>) =>
  ColumnView.make({ property: PropertyApiName.make(property), total })
)

const groupedBy: {
  (columns: TableView["columns"]): (groupBy: ReadonlyArray<string>) => TableView
  (groupBy: ReadonlyArray<string>, columns: TableView["columns"]): TableView
} = dual(2, (groupBy: ReadonlyArray<string>, columns: TableView["columns"]) =>
  TableView.make({ columns, groupBy: A.map(groupBy, (property) => PropertyApiName.make(property)) })
)

const allLeaves = (groups: ReadonlyArray<GroupNode>): ReadonlyArray<GroupNode> =>
  A.flatMap(groups, (group) => (A.isReadonlyArrayNonEmpty(group.groups) ? allLeaves(group.groups) : [group]))

layer(scratchItemsLayer)("the groups against the oracle", (it) => {
  it.effect(
    "groups Category then UoM with each group's count and subtotals as the oracle does, a code in the order its words read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      const view = groupedBy(
        ["category", "uom"],
        [
          column("unitCost", O.some("Sum")),
          column("quantityOnHand", O.some("Sum")),
          column("firstReceivedOn", O.some("Filled"))
        ]
      )
      const summary = yield* source.summary(TableQuery.make({}), summaryRequestOf(view, table.columns))
      expect(A.map(summary.groups, writtenGroup)).toEqual(oracleSums)
      // The groups add up to the count line, which still counts rows.
      expect(summary.rows).toBe(155)
      expect(A.reduce(summary.groups, 0, (sum, group) => sum + group.count)).toBe(155)
      expect(A.reduce(allLeaves(summary.groups), 0, (sum, group) => sum + group.rows.length)).toBe(155)
    })
  )

  it.effect.each([
    ["median", "Median", oracleMedians],
    ["average", "Avg", oracleAverages]
  ] as const)(
    "works out the %s of each group as the oracle does",
    Effect.fnUntraced(function* ([, calculation, oracle]): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      const view = groupedBy(["category", "uom"], [column("unitCost", O.some(calculation))])
      const summary = yield* source.summary(TableQuery.make({}), summaryRequestOf(view, table.columns))
      const found = A.map(summary.groups, (group) => [
        groupedValueText(group.key),
        written(A.head(group.subtotals).pipe(O.getOrThrow).result),
        A.map(group.groups, (inner) => [
          groupedValueText(inner.key),
          written(A.head(inner.subtotals).pipe(O.getOrThrow).result)
        ])
      ])
      expect(found).toEqual(oracle)
    })
  )

  it.effect(
    "puts the blank days in Not set, last, and every other day in a group of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      const summary = yield* source.summary(
        TableQuery.make({}),
        summaryRequestOf(groupedBy(["firstReceivedOn"], [column("name", O.none())]), table.columns)
      )
      expect(summary.groups.length).toBe(133)
      const last = A.last(summary.groups)
      expect(O.map(last, (group) => [group.key._tag, group.count])).toEqual(O.some(["NotSet", 22]))
      expect(O.map(A.head(summary.groups), (group) => groupedValueText(group.key))).toEqual(O.some("2019-01-02"))
    })
  )

  it.effect(
    "keys a quantity on its value and its unit together, and Active on yes or no",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      const byQuantity = yield* source.summary(
        TableQuery.make({}),
        summaryRequestOf(
          groupedBy(["quantityOnHand"], [column("name", O.none()), column("quantityOnHand", O.some("ExactDistinct"))]),
          table.columns
        )
      )
      expect(byQuantity.groups.length).toBe(130)
      // Distinct under the same column counts what its groups count (PG1, one rule).
      expect(A.map(byQuantity.totals, (total) => written(total.result))).toEqual(["130"])
      // Asked with no unit, the same column keys on the value alone (PG1's other reading).
      const byValue = yield* source.summary(
        TableQuery.make({}),
        SummaryRequest.make({
          totals: [],
          coverage: [],
          groupBy: [GroupLevel.make({ property: PropertyApiName.make("quantityOnHand") })]
        })
      )
      expect(byValue.groups.length).toBe(125)
      const active = yield* source.summary(
        TableQuery.make({}),
        summaryRequestOf(groupedBy(["isActive"], [column("name", O.none())]), table.columns)
      )
      // Grouped by a yes or no, the Yes group comes first (decision a-yes-group-comes-first-and-a-sort-puts-no-first).
      expect(A.map(active.groups, (group) => [groupedValueText(group.key), group.count])).toEqual([
        ["true", 141],
        ["false", 14]
      ])
    })
  )

  it.effect(
    "refuses grouping by a list of text and by a group of fields, naming the column",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | TableSummary,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      for (const property of ["tags", "dimensions", "vendors"]) {
        const refused = yield* Effect.flip(
          source.summary(
            TableQuery.make({}),
            SummaryRequest.make({
              totals: [],
              coverage: [],
              groupBy: [GroupLevel.make({ property: PropertyApiName.make(property) })]
            })
          )
        )
        expect([property, A.map(refused.reasons, (reason) => reason.type)]).toEqual([property, ["GroupingNotAllowed"]])
      }
      // The view never asks it: a column that may not group is left out of the request.
      expect(summaryRequestOf(groupedBy(["tags"], [column("name", O.none())]), table.columns).groupBy).toEqual([])
    })
  )

  it.effect(
    "grouped and sorted by Active, the Yes group comes first and a sort ascending puts No first inside a group",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      const sortedBy = (direction: "Asc" | "Desc") =>
        TableQuery.make({
          orderBy: [PropertyOrdering.make({ property: PropertyApiName.make("isActive"), direction: O.some(direction) })]
        })
      const readerNamed = (name: string) =>
        O.getOrThrow(A.findFirst(metadata.ordered, (reader) => reader.name === name))
      const keyOf = (row: Parameters<ReturnType<typeof readerNamed>["value"]>[0]) =>
        String(O.getOrThrow(readerNamed("id").value(row)))
      const activeOf = (key: string) =>
        A.findFirst(rows, (row) => keyOf(row) === key).pipe(
          O.flatMap((row) => readerNamed("isActive").value(row)),
          O.getOrThrow
        )
      // Whether a list reads in an order: each one not before the one ahead of it.
      const inOrder: {
        (order: Order.Order<boolean>): (values: ReadonlyArray<unknown>) => boolean
        (values: ReadonlyArray<unknown>, order: Order.Order<boolean>): boolean
      } = dual(2, (values: ReadonlyArray<unknown>, order: Order.Order<boolean>) =>
        A.every(A.zip(values, A.drop(values, 1)), ([self, that]) => order(self === true, that === true) <= 0)
      )
      for (const direction of ["Asc", "Desc"] as const) {
        // The groups' order is the group rule's whichever way the rows sort.
        const byActive = yield* source.summary(
          sortedBy(direction),
          summaryRequestOf(groupedBy(["isActive"], [column("name", O.none())]), table.columns)
        )
        expect(A.map(byActive.groups, (group) => groupedValueText(group.key))).toEqual(["true", "false"])
      }
      // Grouped by Category and sorted by Active, each group's rows read in the query's order, as the screen draws
      // them: No first ascending, Yes first descending.
      const inGroups = Effect.fnUntraced(function* (
        direction: "Asc" | "Desc"
      ): Effect.fn.Return<unknown[][], QueryRefused> {
        const sorted = yield* source.rows(sortedBy(direction))
        const keys = A.map(sorted.rows, keyOf)
        const summary = yield* source.summary(
          sortedBy(direction),
          summaryRequestOf(groupedBy(["category"], [column("name", O.none())]), table.columns)
        )
        return A.map(summary.groups, (group) =>
          A.map(
            A.sort(
              group.rows,
              Order.mapInput(Order.Number, (key: string) =>
                A.findFirstIndex(keys, (found) => found === key).pipe(O.getOrThrow)
              )
            ),
            activeOf
          )
        )
      })
      const ascending = yield* inGroups("Asc")
      const descending = yield* inGroups("Desc")
      expect(A.every(ascending, (actives) => inOrder(actives, Order.Boolean))).toBe(true)
      expect(A.every(descending, (actives) => inOrder(actives, Order.flip(Order.Boolean)))).toBe(true)
      // Some group holds both, so the order inside it is seen.
      expect(A.some(ascending, (actives) => A.contains(actives, false) && A.contains(actives, true))).toBe(true)
      expect(A.map(ascending, (actives) => actives[0])).not.toEqual(A.map(descending, (actives) => actives[0]))
    })
  )
})
