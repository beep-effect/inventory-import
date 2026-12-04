import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { itemsLayout, itemsTable } from "../DataTable.data.tsx"
import { everyTypeAround, everyTypeLayout, everyTypeTable } from "../EveryType.data.tsx"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { readView, writeView } from "./TableAddress.rules.ts"
import { QueryKey, ViewKey } from "./TableAddress.ts"
import {
  initialView,
  moveColumn,
  pinColumn,
  resetWidth,
  resizeColumn,
  unpinColumn
} from "./TableView.rules.ts"
import type { TableView } from "./TableView.ts"

const name = PropertyApiName.make
const base = initialView(itemsLayout, 1440 - 255, 74)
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
      ["order", "name,category,sku,uom,unitCost,quantityOnHand,reorderPoint,isActive,lotTracked,tags,firstReceivedOn,discontinuedOn,dimensions,vendors,createdAt"]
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

  it("keeps two pinned columns in the order they were pinned, from the pin key alone", () => {
    const first = sure(pinColumn(base, base, name("unitCost"), room))
    const view = sure(pinColumn(first, base, name("sku"), room))
    expect(writeView(view, options)).toEqual([["pin", "unitCost.start,sku.start"]])
    expect(order(readView(writeView(view, options), options).value).slice(0, 3)).toEqual(["unitCost", "sku", "name"])
  })

  it("reads a link written before this build as it read then", () => {
    const read = readView([["hide", "sku"], ["pin", "name.start"]], options)
    expect(read.refused).toEqual([])
    expect(A.take(order(read.value), 2)).toEqual(["name", "sku"])
    expect(A.every(read.value.columns, (column, index) => O.getOrUndefined(column.width) === O.getOrUndefined(base.columns[index]!.width))).toBe(true)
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
      O.getOrUndefined(O.flatMap(A.findFirst(read.value.columns, (column) => column.property === property), (c) => c.width))
    expect([widthOf("tags"), widthOf("vendors")]).toEqual([150, 300])
  })

  it("names no column after a key of the view or the query, on either table", () => {
    const keys: ReadonlyArray<string> = A.appendAll(ViewKey.literals, QueryKey.literals)
    const names = A.appendAll(
      Result.match(itemsTable, { onFailure: () => [], onSuccess: (found) => A.map(found.columns, (c) => c.property.name) }),
      Result.match(everyTypeTable, {
        onFailure: () => [],
        onSuccess: (found) => A.map(found.columns, (c) => c.property.name)
      })
    )
    expect(names.length).toBeGreaterThan(20)
    A.forEach(names, (column) => expect(keys).not.toContain(column))
    expect(initialView(everyTypeLayout, 1440, everyTypeAround).columns.length).toBeGreaterThan(0)
  })
})
