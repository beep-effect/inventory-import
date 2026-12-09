import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import { PropertyApiName } from "@beep/table-schema/Identifier"
import { QueryKey, ViewKey } from "@beep/table-schema/TableAddress"
import { ColumnView, TableView } from "@beep/table-schema/TableView"

import { readQuery, readView, writeView } from "@inventory/data-table/TableAddress.rules"
import {
  initialView,
  moveColumn,
  pinColumn,
  resetWidth,
  resizeColumn,
  unpinColumn
} from "@inventory/data-table/TableView.rules"

import { itemsLayout, itemsTable } from "../../DataTable.data.tsx"
import { everyTypeAround, everyTypeLayout, everyTypeTable } from "../../EveryType.data.tsx"

const name = PropertyApiName.make
const base = itemsLayout.pipe(Result.getOrThrow, initialView(1440 - 255, 74))
const options = { prefix: "", base }
const room = 1366
const sure = (view: O.Option<TableView>): TableView => O.getOrThrow(view)
const order = (view: TableView) => A.map(view.columns, (column) => column.property)

describe("moving, pinning and sizing in the address", () => {
  it("writes nothing for the view the table opened with", () => {
    expect(writeView(base, options)).toEqual([])
  })

  it("writes a pin alone as pin, a move as the whole order, and a width as its column and pixels", () => {
    const pinned = sure(pinColumn(base, base, name("unitCost"), room))
    expect(writeView(pinned, options)).toEqual([["pin", "unitCost.start"]])
    const moved = sure(moveColumn(base, base, name("sku"), "Right"))
    expect(writeView(moved, options)).toEqual([
      [
        "order",
        "name,category,sku,uom,unitCost,quantityOnHand,reorderPoint,isActive,lotTracked,tags,firstReceivedOn,discontinuedOn,dimensions,vendors,createdAt"
      ]
    ])
    const sized = resizeColumn(base, name("unitCost"), 144, room)
    expect(writeView(sized, options)).toEqual([["width", "unitCost.144"]])
  })

  it("writes no key once a move, a pin or a width is undone", () => {
    const moved = sure(moveColumn(base, base, name("sku"), "Right"))
    expect(writeView(sure(moveColumn(moved, base, name("sku"), "Left")), options)).toEqual([])
    const pinned = sure(pinColumn(base, base, name("unitCost"), room))
    expect(writeView(sure(unpinColumn(pinned, base, name("unitCost"))), options)).toEqual([])
    const sized = resizeColumn(base, name("unitCost"), 300, room)
    expect(writeView(resetWidth(sized, base, name("unitCost")), options)).toEqual([])
    // A drag that ends where it began writes the width the column opened with: nothing.
    expect(writeView(resizeColumn(base, name("unitCost"), 104.4, room), options)).toEqual([])
  })

  it("reads each back", () => {
    const moved = sure(moveColumn(base, base, name("tags"), "Left"))
    const pinned = sure(pinColumn(moved, base, name("vendors"), room))
    const view = resizeColumn(pinned, name("tags"), 212, room)
    const back = readView(writeView(view, options), options)
    expect([back.value, back.refused]).toEqual([view, []])
  })

  it("keeps two pinned columns in the order they were pinned with the order key, since pin names a set", () => {
    const first = sure(pinColumn(base, base, name("unitCost"), room))
    const view = sure(pinColumn(first, base, name("sku"), room))
    expect(writeView(view, options)).toEqual([
      ["pin", "unitCost.start,sku.start"],
      [
        "order",
        "unitCost,sku,name,category,uom,quantityOnHand,reorderPoint,isActive,lotTracked,tags,firstReceivedOn,discontinuedOn,dimensions,vendors,createdAt"
      ]
    ])
    expect(A.take(order(readView(writeView(view, options), options).value), 3)).toEqual(["unitCost", "sku", "name"])
    // Pinned in the definition's order, the pins alone give it: no order key.
    const inOrder = pinColumn(base, base, name("sku"), room).pipe(
      O.flatMap(pinColumn(base, name("unitCost"), room)),
      sure
    )
    expect(writeView(inOrder, options)).toEqual([["pin", "sku.start,unitCost.start"]])
  })

  it("reads a link written before this build as it read then", () => {
    const read = readView(
      [
        ["hide", "sku"],
        ["pin", "name.start"]
      ],
      options
    )
    expect(read.refused).toEqual([])
    expect(A.take(order(read.value), 2)).toEqual(["name", "sku"])
    expect(
      A.every(read.value.columns, (column, index) =>
        Eq.equals(column.width, A.get(base.columns, index).pipe(O.getOrThrow).width)
      )
    ).toBe(true)
  })

  // Each drawn as the reader at 9f4b6a91e (before order and width) read it, its columns then laid out by placeHeld:
  // the shown columns in order, each with its pin, and what it refused. Captured from that commit's own reader.
  const before: ReadonlyArray<{
    readonly table: "items" | "every"
    readonly entries: ReadonlyArray<readonly [string, string]>
    readonly refused: ReadonlyArray<string>
    readonly drawn: ReadonlyArray<string>
  }> = [
    {
      table: "items",
      entries: [["pin", "sku.start,name.start"]],
      refused: [],
      drawn: [
        "name:Start",
        "sku:Start",
        "category:None",
        "uom:None",
        "unitCost:None",
        "quantityOnHand:None",
        "isActive:None",
        "vendors:None"
      ]
    },
    {
      table: "items",
      entries: [["pin", "name.start,sku.start"]],
      refused: [],
      drawn: [
        "name:Start",
        "sku:Start",
        "category:None",
        "uom:None",
        "unitCost:None",
        "quantityOnHand:None",
        "isActive:None",
        "vendors:None"
      ]
    },
    {
      table: "items",
      entries: [
        ["hide", "sku"],
        ["pin", "name.start"]
      ],
      refused: [],
      drawn: [
        "name:Start",
        "category:None",
        "uom:None",
        "unitCost:None",
        "quantityOnHand:None",
        "reorderPoint:None",
        "isActive:None",
        "lotTracked:None",
        "tags:None",
        "firstReceivedOn:None",
        "discontinuedOn:None",
        "dimensions:None",
        "vendors:None",
        "createdAt:None"
      ]
    },
    {
      table: "items",
      entries: [["pin", "unitCost.start,uom.start"]],
      refused: [],
      drawn: [
        "uom:Start",
        "unitCost:Start",
        "name:None",
        "sku:None",
        "category:None",
        "quantityOnHand:None",
        "isActive:None",
        "vendors:None"
      ]
    },
    {
      table: "items",
      entries: [
        ["pin", "uom.start,quantityOnHand.start,name.start"],
        ["hide", "category"]
      ],
      refused: [],
      drawn: [
        "name:Start",
        "uom:Start",
        "quantityOnHand:Start",
        "sku:None",
        "unitCost:None",
        "reorderPoint:None",
        "isActive:None",
        "lotTracked:None",
        "tags:None",
        "firstReceivedOn:None",
        "discontinuedOn:None",
        "dimensions:None",
        "vendors:None",
        "createdAt:None"
      ]
    },
    {
      table: "items",
      entries: [
        ["show", "tags,vendors"],
        ["pin", "vendors.start,tags.start"]
      ],
      refused: [],
      drawn: [
        "tags:Start",
        "vendors:Start",
        "name:None",
        "sku:None",
        "category:None",
        "uom:None",
        "unitCost:None",
        "quantityOnHand:None",
        "isActive:None"
      ]
    },
    {
      table: "every",
      entries: [["pin", "boolean.start"]],
      refused: ['pin: "boolean.start"'],
      drawn: [
        "name:None",
        "flag:None",
        "byte:None",
        "short:None",
        "integer:None",
        "long:None",
        "float:None",
        "double:None",
        "decimal:None",
        "day:None",
        "instant:None",
        "tags:None",
        "size:None"
      ]
    },
    {
      table: "every",
      entries: [["pin", "integer.start,boolean.start"]],
      refused: ['pin: "boolean.start"'],
      drawn: [
        "integer:Start",
        "name:None",
        "flag:None",
        "byte:None",
        "short:None",
        "long:None",
        "float:None",
        "double:None",
        "decimal:None",
        "day:None",
        "instant:None",
        "tags:None",
        "size:None"
      ]
    }
  ]

  it.each(before)("reads $entries as the reader before order and width did", ({ drawn, entries, refused, table }) => {
    const opened =
      table === "items" ? base : everyTypeLayout.pipe(Result.getOrThrow, initialView(1440, everyTypeAround))
    const read = readView(entries, { prefix: "", base: opened })
    expect(read.refused).toEqual(refused)
    expect(
      A.map(
        A.filter(read.value.columns, (column) => !column.hidden),
        (column) => `${column.property}:${column.pin}`
      )
    ).toEqual(drawn)
  })

  it("puts a column the order leaves out after the ones it names, in the table's order", () => {
    const read = readView([["order", "sku,name"]], options)
    expect(read.refused).toEqual([])
    expect(A.take(order(read.value), 4)).toEqual(["sku", "name", "category", "uom"])
  })

  it("refuses a column it does not have, a column ordered twice, a width out of range and a second width", () => {
    const read = readView(
      [
        ["order", "sku,nope,sku"],
        ["width", "tags.20,tags.200,unitCost.9000,nope.100,dimensions.x,vendors.300,vendors.310"]
      ],
      options
    )
    expect(read.refused).toEqual([
      'order: no column "nope"',
      'order: "sku" twice',
      'width: "tags.20" is not a width from 48 to 800',
      // As a second format or calculation is: the first part that names a column is its one, read or refused.
      'width: "tags.200" is a second width of tags',
      'width: "unitCost.9000" is not a width from 48 to 800',
      'width: no column "nope"',
      'width: "dimensions.x" is not a width from 48 to 800',
      'width: "vendors.310" is a second width of vendors'
    ])
    const widthOf = (property: string) =>
      A.findFirst(read.value.columns, (column) => column.property === property).pipe(
        O.flatMap((c) => c.width),
        O.getOrThrow
      )
    expect([widthOf("tags"), widthOf("vendors")]).toEqual([150, 300])
  })

  it("reads a key the address holds twice once, and refuses the second by name", () => {
    const read = readView(
      [
        ["width", "name.300"],
        ["width", "name.200"],
        ["pin", "uom.start"],
        ["pin", "sku.start"]
      ],
      options
    )
    expect(read.refused).toEqual(['pin: "sku.start" is a second pin key', 'width: "name.200" is a second width key'])
    const widthOf = (property: string) =>
      A.findFirst(read.value.columns, (column) => column.property === property).pipe(
        O.flatMap((c) => c.width),
        O.getOrThrow
      )
    expect([widthOf("name"), order(read.value)[0]]).toEqual([300, "uom"])
    const columns = Result.match(itemsTable, { onFailure: () => [], onSuccess: (found) => found.columns })
    const query = readQuery(
      [
        ["sort", "name.desc"],
        ["sort", "sku.asc"]
      ],
      {
        prefix: "",
        columns
      }
    )
    expect(query.refused).toEqual(['sort: "sku.asc" is a second sort key'])
    expect(A.map(query.value.orderBy, (key) => key.property)).toEqual(["name"])
  })

  it("refuses a pin to the end with a note naming it, and still reads the address's other keys", () => {
    const read = readView(
      [
        ["pin", "sku.end,unitCost.start"],
        ["width", "name.300"],
        ["hide", "category"],
        ["order", "uom,name"]
      ],
      options
    )
    expect(read.refused).toEqual(['pin: "sku.end" pins to the end, which a link cannot'])
    const columnOf = (property: string) => A.findFirst(read.value.columns, (column) => column.property === property)
    expect(O.map(columnOf("sku"), (column) => column.pin)).toEqual(O.some("None"))
    expect(O.map(columnOf("unitCost"), (column) => column.pin)).toEqual(O.some("Start"))
    expect(O.flatMap(columnOf("name"), (column) => column.width)).toEqual(O.some(300))
    expect(O.map(columnOf("category"), (column) => column.hidden)).toEqual(O.some(true))
    expect(A.take(order(read.value), 3)).toEqual(["unitCost", "uom", "name"])
    // An end pin alone leaves the view as it opened, but for the note.
    const alone = readView([["pin", "vendors.end"]], options)
    expect([alone.value, alone.refused]).toEqual([base, ['pin: "vendors.end" pins to the end, which a link cannot']])
  })

  it("leaves a column the table's definition holds at the end where it is, named by the pin key or not", () => {
    const held = TableView.make(
      Struct.assign(base, {
        columns: A.map(base.columns, (column) =>
          column.property === "createdAt" ? ColumnView.make(Struct.assign(column, { pin: "End" } as const)) : column
        )
      })
    )
    const heldOptions = { prefix: "", base: held }
    const pinOf: {
      (property: string): (view: TableView) => O.Option<"None" | "End" | "Start">
      (view: TableView, property: string): O.Option<"None" | "End" | "Start">
    } = dual(2, (view: TableView, property: string) =>
      O.map(
        A.findFirst(view.columns, (column) => column.property === property),
        (column) => column.pin
      )
    )
    const repeated = readView([["pin", "unitCost.start,createdAt.end"]], heldOptions)
    expect([repeated.refused, pinOf(repeated.value, "createdAt"), pinOf(repeated.value, "unitCost")]).toEqual([
      [],
      O.some("End"),
      O.some("Start")
    ])
    const left = readView([["pin", "unitCost.start"]], heldOptions)
    expect([left.refused, pinOf(left.value, "createdAt")]).toEqual([[], O.some("End")])
    // A pin to the start of that column cannot move it, so the note names it rather than dropping it unsaid.
    const moved = readView([["pin", "createdAt.start,unitCost.start"]], heldOptions)
    expect([moved.refused, pinOf(moved.value, "createdAt"), pinOf(moved.value, "unitCost")]).toEqual([
      ['pin: "createdAt.start" pins a column this table holds at the end'],
      O.some("End"),
      O.some("Start")
    ])
    // A person's pin beside the definition's reads back as it was written.
    const pinned = sure(pinColumn(held, held, name("unitCost"), room))
    expect(readView(writeView(pinned, heldOptions), heldOptions)).toEqual({ value: pinned, refused: [] })
  })

  it("names no column after a key of the view or the query, on either table", () => {
    const keys: ReadonlyArray<string> = A.appendAll(ViewKey.literals, QueryKey.literals)
    const names = A.appendAll(
      Result.match(itemsTable, {
        onFailure: () => [],
        onSuccess: (found) => A.map(found.columns, (c) => c.property.name)
      }),
      Result.match(everyTypeTable, {
        onFailure: () => [],
        onSuccess: (found) => A.map(found.columns, (c) => c.property.name)
      })
    )
    expect(names.length).toBeGreaterThan(20)
    A.forEach(names, (column) => expect(keys).not.toContain(column))
    expect(everyTypeLayout.pipe(Result.getOrThrow, initialView(1440, everyTypeAround)).columns.length).toBeGreaterThan(
      0
    )
  })
})
