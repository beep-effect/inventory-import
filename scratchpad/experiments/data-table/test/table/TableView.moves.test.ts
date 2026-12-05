import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { itemsAround, itemsLayout } from "../../DataTable.data.tsx"
import { everyTypeAround, everyTypeLayout } from "../../EveryType.data.tsx"
import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import {
  drawnEdge,
  groupByPin,
  heldByDefinition,
  heldInRoom,
  hideColumn,
  iconRoom,
  inViewOrder,
  initialView,
  laidOutApart,
  leavesRoom,
  moveColumn,
  pinColumn,
  reorderColumns,
  resetColumns,
  resetWidth,
  resizeColumn,
  runOf,
  shownWidths,
  stepInList,
  switchTypeIcons,
  unpinColumn,
  widthForEdge,
  widthRange
} from "../../table/TableView.rules.ts"
import type { TableView } from "../../table/TableView.ts"

const name = PropertyApiName.make
const wide = 1440
const items = initialView(Result.getOrThrow(itemsLayout), Number.POSITIVE_INFINITY, itemsAround)
const opened = hideColumn(items, PropertyApiName.make("reorderPoint"))
const everyType = initialView(Result.getOrThrow(everyTypeLayout), wide, everyTypeAround)
const room = 1366

const order = (view: TableView) => A.map(view.columns, (column) => column.property)
const pins = (view: TableView) => A.map(view.columns, (column) => `${column.property}.${column.pin}`)
const sure = (view: O.Option<TableView>): TableView => O.getOrThrow(view)

describe("moving a column", () => {
  it("swaps it with its neighbour, and Move left then Move right gives the view back", () => {
    const moved = sure(moveColumn(items, items, name("sku"), "Right"))
    expect(A.take(order(moved), 4)).toEqual(["name", "category", "sku", "uom"])
    expect(sure(moveColumn(moved, items, name("sku"), "Left"))).toEqual(items)
  })

  it("has no Move left on the first column and no Move right on the last", () => {
    expect(O.isNone(moveColumn(items, items, name("name"), "Left"))).toBe(true)
    expect(O.isNone(moveColumn(items, items, name("createdAt"), "Right"))).toBe(true)
  })

  it("steps over a hidden column, which keeps its slot", () => {
    // Reorder point hidden, between Qty on hand and Active.
    const moved = sure(moveColumn(opened, opened, name("quantityOnHand"), "Right"))
    expect(A.take(A.drop(order(moved), 5), 3)).toEqual(["isActive", "reorderPoint", "quantityOnHand"])
  })

  it("never moves a column the definition holds, nor a column past it", () => {
    expect(heldByDefinition(everyType, name("name"))).toBe(true)
    expect(O.isNone(moveColumn(everyType, everyType, name("name"), "Right"))).toBe(true)
    const pinned = sure(pinColumn(everyType, everyType, name("flag"), room))
    expect(O.isNone(moveColumn(pinned, everyType, name("flag"), "Left"))).toBe(true)
  })

  it("never moves a column across a held boundary", () => {
    const pinned = sure(pinColumn(items, items, name("unitCost"), room))
    expect(O.isNone(moveColumn(pinned, items, name("unitCost"), "Right"))).toBe(true)
    expect(O.isNone(moveColumn(pinned, items, name("name"), "Left"))).toBe(true)
  })
})

describe("reordering from the View list", () => {
  it("puts the listed columns in the new order and keeps the unlisted ones in their slots", () => {
    const listed = A.filter(order(items), (column) => column !== "name")
    const moved = sure(
      reorderColumns(
        items,
        items,
        A.prepend(
          A.filter(listed, (c) => c !== "tags"),
          name("tags")
        )
      )
    )
    expect(A.take(order(moved), 3)).toEqual(["name", "tags", "sku"])
  })

  it("refuses a list that is not a permutation, or that carries a column across a held boundary", () => {
    expect(O.isNone(reorderColumns(items, items, [name("sku"), name("sku")]))).toBe(true)
    const pinned = sure(pinColumn(items, items, name("unitCost"), room))
    const across = A.map(order(pinned), (column) =>
      column === "unitCost" ? name("sku") : column === "sku" ? name("unitCost") : column
    )
    expect(O.isNone(reorderColumns(pinned, items, across))).toBe(true)
  })
})

describe("pinning a column", () => {
  it("holds it at the start after the held ones, and Unpin gives the view back", () => {
    const pinned = sure(pinColumn(items, items, name("unitCost"), room))
    expect(A.take(pins(pinned), 2)).toEqual(["unitCost.Start", "name.None"])
    expect(sure(unpinColumn(pinned, items, name("unitCost")))).toEqual(items)
    const second = sure(pinColumn(pinned, items, name("sku"), room))
    expect(A.take(order(second), 3)).toEqual(["unitCost", "sku", "name"])
    expect(sure(unpinColumn(sure(unpinColumn(second, items, name("unitCost"))), items, name("sku")))).toEqual(items)
  })

  it("puts a column pinned beside the definition's after it, and never pins, unpins or moves the definition's", () => {
    const pinned = sure(pinColumn(everyType, everyType, name("decimal"), room))
    expect(A.take(order(pinned), 2)).toEqual(["name", "decimal"])
    expect(O.isNone(unpinColumn(everyType, everyType, name("name")))).toBe(true)
    expect(O.isNone(pinColumn(everyType, everyType, name("name"), room))).toBe(true)
  })

  it("does not pin a hidden column, a pinned one, or one that would leave no value room to be seen", () => {
    expect(O.isNone(pinColumn(opened, opened, name("reorderPoint"), room))).toBe(true)
    const pinned = sure(pinColumn(items, items, name("unitCost"), room))
    expect(O.isNone(pinColumn(pinned, items, name("unitCost"), room))).toBe(true)
    // In 500 px, Vendors (232) held leaves room for the widest left, Name (200); Name held too leaves none for
    // Dimensions (176): 432 + 176 > 500.
    const one = sure(pinColumn(items, items, name("vendors"), 500))
    expect(leavesRoom(one, 500)).toBe(true)
    expect(O.isNone(pinColumn(one, items, name("name"), 500))).toBe(true)
  })

  it("keeps a view grouped by where its columns are held", () => {
    const pinned = sure(pinColumn(items, items, name("createdAt"), room))
    expect(groupByPin(pinned)).toEqual(pinned)
  })
})

describe("sizing a column", () => {
  it("holds a width to 48 to 800 pixels, whole", () => {
    const widthOf = (view: TableView) => A.findFirst(view.columns, (column) => column.property === "unitCost")
    expect(O.flatMap(widthOf(resizeColumn(items, name("unitCost"), 20, room)), (c) => c.width)).toEqual(O.some(48))
    expect(O.flatMap(widthOf(resizeColumn(items, name("unitCost"), 9000, room)), (c) => c.width)).toEqual(O.some(800))
    expect(O.flatMap(widthOf(resizeColumn(items, name("unitCost"), 143.6, room)), (c) => c.width)).toEqual(O.some(144))
  })

  it("returns a column to the width the table opened with", () => {
    const sized = resizeColumn(items, name("unitCost"), 300, room)
    expect(resetWidth(sized, items, name("unitCost"))).toEqual(items)
  })

  it("keeps a held column no wider than leaves every other value room to be seen", () => {
    const pinned = sure(pinColumn(items, items, name("unitCost"), 600))
    const [, most] = widthRange(pinned, name("unitCost"), 600)
    // The widest column not held is Vendors, 232: 600 - 232 = 368.
    expect(most).toBe(368)
    expect(leavesRoom(resizeColumn(pinned, name("unitCost"), 800, 600), 600)).toBe(true)
    expect(leavesRoom(resizeColumn(pinned, name("vendors"), 800, 600), 600)).toBe(true)
  })

  it("draws each column wider by its icon's room while the type icons are on, and at its set width at rest", () => {
    // The Items layout's ten columns at their set widths; with the icons the four that read cut (UoM, Unit cost, Qty on
    // hand, Active) have their 22 px back, and so does every other.
    const atRest = initialView(Result.getOrThrow(itemsLayout), wide, itemsAround)
    const rest = A.map(shownWidths(atRest, 0, 0), ([, width]) => width)
    const withIcons = A.map(shownWidths(switchTypeIcons(atRest), 0, 0), ([, width]) => width)
    expect(rest).toEqual([200, 104, 136, 84, 104, 136, 116, 98, 124, 232])
    expect(withIcons).toEqual(A.map(rest, (width) => width + 22))
    expect([iconRoom(opened), iconRoom(switchTypeIcons(opened))]).toEqual([0, 22])
  })

  it("keeps a held column's own width the room less its icon's, so the view keeps the width a person gave", () => {
    const pinned = sure(pinColumn(items, items, name("unitCost"), 600))
    const [, most] = widthRange(switchTypeIcons(pinned), name("unitCost"), 600)
    // Vendors drawn 232 + 22, Unit cost's own icon room 22: 600 - 254 - 22 = 324.
    expect(most).toBe(324)
    const sized = resizeColumn(switchTypeIcons(pinned), name("unitCost"), 300, 600)
    const own = A.findFirst(sized.columns, (column) => column.property === "unitCost")
    expect(O.flatMap(own, (c) => c.width)).toEqual(O.some(300))
  })

  it("puts a dragged edge under the pointer, in a table spread to fill its frame and in one wider than it", () => {
    // The default Items view at 1440: 1094 px of set widths spread over a 1366 px frame; Unit cost is fifth.
    const spread = { before: 200 + 104 + 136 + 84, after: 136 + 98 + 232, frame: 1366 }
    const at = drawnEdge({ ...spread, own: 104 })
    const set = widthForEdge(at + 40, spread, [48, 800])
    expect(Math.abs(drawnEdge({ ...spread, own: set }) - (at + 40))).toBeLessThan(1)
    const wider = { before: 524, after: 1458, frame: 1366 }
    expect(widthForEdge(drawnEdge({ ...wider, own: 104 }) + 40, wider, [48, 800])).toBe(144)
  })
})

describe("one order everywhere", () => {
  it("lists things by their column's place in the view, the definition's order when nothing moved", () => {
    const things = ["vendors", "sku", "extra", "name"]
    expect(inViewOrder(things, items, (thing) => thing)).toEqual(["name", "sku", "vendors", "extra"])
    const moved = sure(moveColumn(items, items, name("name"), "Right"))
    expect(inViewOrder(things, moved, (thing) => thing)).toEqual(["sku", "name", "vendors", "extra"])
  })
})

describe("a step in the View list", () => {
  const listed = (view: TableView) =>
    A.map(view.columns, (column) => ({ id: column.property, run: runOf(view, items, column.property) }))

  it("swaps a column with its neighbour within its run, and reorders the view as the list does", () => {
    const steps = pinColumn(items, items, name("unitCost"), room).pipe(
      O.flatMap(pinColumn(items, name("uom"), room)),
      sure
    )
    expect(order(steps).slice(0, 3)).toEqual(["unitCost", "uom", "name"])
    const down = O.getOrThrow(stepInList(listed(steps), "sku", 1))
    expect(down.slice(0, 5)).toEqual(["unitCost", "uom", "name", "category", "sku"])
    expect(
      order(
        sure(
          reorderColumns(
            steps,
            items,
            A.map(down, (id) => name(id))
          )
        )
      )
    ).toEqual(down)
    expect(O.getOrThrow(stepInList(listed(steps), "uom", -1)).slice(0, 2)).toEqual(["uom", "unitCost"])
  })

  it("refuses a step out of the column's run and at the list's ends", () => {
    const steps = pinColumn(items, items, name("unitCost"), room).pipe(
      O.flatMap(pinColumn(items, name("uom"), room)),
      sure
    )
    // SKU is the first column not pinned, after Name: it never moves up past the pinned ones.
    expect(stepInList(listed(steps), "name", -1)).toEqual(O.none())
    expect(stepInList(listed(steps), "uom", 1)).toEqual(O.none())
    expect(stepInList(listed(steps), "unitCost", -1)).toEqual(O.none())
    expect(stepInList(listed(steps), "createdAt", 1)).toEqual(O.none())
  })

  it("never moves a column the definition holds, nor a column past it", () => {
    const run = A.map(everyType.columns, (column) => ({
      id: column.property,
      run: runOf(everyType, everyType, column.property)
    }))
    const held = A.filter(run, (column) => column.run === "Held")
    expect(held.length).toBeGreaterThan(0)
    A.forEach(held, (column) => {
      expect(stepInList(run, column.id, 1)).toEqual(O.none())
      expect(stepInList(run, column.id, -1)).toEqual(O.none())
    })
    A.forEach(run, (column) =>
      A.forEach([-1, 1] as const, (by) =>
        O.map(stepInList(run, column.id, by), (next) =>
          expect(
            O.isSome(
              reorderColumns(
                everyType,
                everyType,
                A.map(next, (id) => name(id))
              )
            )
          ).toBe(true)
        )
      )
    )
  })
})

describe("held columns in a narrower frame", () => {
  // As `?pin=uom.start,name.start&width=uom.800` reads: UoM at 800 px and Name held, made where the room was 1366.
  const wideUom = resizeColumn(sure(pinColumn(items, items, name("uom"), room)), name("uom"), 800, room)
  const both = sure(pinColumn(wideUom, items, name("name"), room))

  it("draws every pin where the frame leaves room for the widest other column", () => {
    expect(heldInRoom(both, items, room)).toEqual({ view: both, released: [] })
  })

  it("lets the last pins go, one at a time, until the widest other column fits beside the rest", () => {
    // In 1,100 px, UoM's 800 and Name's 200 leave 100, less than the widest other column (Vendors, 232); with Name let
    // go, 300 are left.
    const drawn = heldInRoom(both, items, 1100)
    expect(drawn.released).toEqual(["name"])
    expect(pins(drawn.view).slice(0, 2)).toEqual(["uom.Start", "name.None"])
    expect(leavesRoom(drawn.view, 1100)).toBe(true)
    // At 1024 by 768 the room is about 950: both go; the view's order is unchanged.
    const narrower = heldInRoom(both, items, 950)
    expect(narrower.released).toEqual(["name", "uom"])
    expect(order(narrower.view)).toEqual(order(both))
  })

  // decisions/2026-12-04-a-column-the-definition-pins-scrolls-too-where-a-screen-cannot-hold-it.md
  it("lets a column the definition holds go too where it would cover the rest, and holds it again on a wider frame", () => {
    // Every type's String, held by the definition, sized to 800 where the room was 1366, then drawn in 600: held, it
    // covered every other column (the review's finding).
    const wideString = resizeColumn(everyType, name("name"), 800, room)
    expect(O.getOrUndefined(wideString.columns[0]!.width)).toBe(800)
    expect(leavesRoom(wideString, 600)).toBe(false)
    const drawn = heldInRoom(wideString, everyType, 600)
    expect(drawn.released).toEqual(["name"])
    expect(pins(drawn.view)[0]).toBe("name.None")
    expect(order(drawn.view)).toEqual(order(wideString))
    expect(leavesRoom(drawn.view, 600)).toBe(true)
    // The view is unchanged, so the heading still offers no Pin, Unpin or Move on it.
    expect(heldByDefinition(everyType, name("name"))).toBe(true)
    expect(O.isNone(pinColumn(wideString, everyType, name("name"), 600))).toBe(true)
    expect(O.isNone(unpinColumn(wideString, everyType, name("name")))).toBe(true)
    expect(O.isNone(moveColumn(wideString, everyType, name("name"), "Right"))).toBe(true)
    expect(runOf(wideString, everyType, name("name"))).toBe("Held")
    // On the frame it was sized in, it holds again.
    expect(heldInRoom(wideString, everyType, room)).toEqual({ view: wideString, released: [] })
  })

  it("lets a person's pins go before the definition's", () => {
    const wideString = resizeColumn(everyType, name("name"), 800, room)
    const flagged = sure(pinColumn(wideString, everyType, name("flag"), room))
    // In 1,100 px, String's 800 and Boolean's 140 leave 160, less than Timestamp's 200; with Boolean let go, 300.
    expect(heldInRoom(flagged, everyType, 1100).released).toEqual(["flag"])
    // In 900, both go, the person's first.
    const both = heldInRoom(flagged, everyType, 900)
    expect(both.released).toEqual(["flag", "name"])
    expect(order(both.view)).toEqual(order(flagged))
  })

  it("keeps the definition's column held at rest wherever its width and the widest other column fit", () => {
    expect(heldInRoom(everyType, everyType, 600)).toEqual({ view: everyType, released: [] })
    expect(heldInRoom(everyType, everyType, 340)).toEqual({ view: everyType, released: [] })
    expect(heldInRoom(everyType, everyType, 339).released).toEqual(["name"])
  })
})

// decisions/2026-12-04-view-offers-reset-columns-after-a-change.md
describe("Reset columns", () => {
  it("is not offered at rest, nor after a hide, a format or a grouping alone", () => {
    expect(laidOutApart(items, items)).toBe(false)
    expect(laidOutApart(hideColumn(items, name("sku")), items)).toBe(false)
  })

  it("is offered once a column is moved, pinned or sized, and not once each is undone", () => {
    const moved = sure(moveColumn(items, items, name("sku"), "Right"))
    const pinned = sure(pinColumn(items, items, name("unitCost"), room))
    const sized = resizeColumn(items, name("unitCost"), 160, room)
    expect([laidOutApart(moved, items), laidOutApart(pinned, items), laidOutApart(sized, items)]).toEqual([
      true,
      true,
      true
    ])
    expect(laidOutApart(sure(moveColumn(moved, items, name("sku"), "Left")), items)).toBe(false)
    expect(laidOutApart(sure(unpinColumn(pinned, items, name("unitCost"))), items)).toBe(false)
    expect(laidOutApart(resetWidth(sized, items, name("unitCost")), items)).toBe(false)
  })

  it("puts back the order, widths and pins, and leaves a hidden column hidden", () => {
    const changed = moveColumn(items, items, name("sku"), "Right").pipe(
      O.flatMap(pinColumn(items, name("uom"), room)),
      sure,
      (view) => hideColumn(view, name("category")),
      (view) => resizeColumn(view, name("name"), 300, room)
    )
    const reset = resetColumns(changed, items)
    expect(order(reset)).toEqual(order(items))
    expect(pins(reset)).toEqual(pins(items))
    expect(A.map(reset.columns, (column) => column.width)).toEqual(A.map(items.columns, (column) => column.width))
    expect(A.map(reset.columns, (column) => column.hidden)).toEqual(
      A.map(items.columns, (column) => column.property === "category" || column.hidden)
    )
  })
})
