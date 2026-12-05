import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { virtualFrom } from "@inventory/data-table/RowWindow.data"
import {
  drawnLines,
  estimatedPitch,
  heightOf,
  isWindowed,
  lineTops,
  measuredPitch,
  rowWindow,
  sameWindow,
  scrollBand
} from "@inventory/data-table/RowWindow.rules"
import { LinePitch, WindowInput } from "@inventory/data-table/values/RowWindow.value"

// The long sample's 15,035 rows, each 37 pixels.
const long = lineTops(A.replicate(37, 15_035))
const total = 15_035 * 37
const inputKeeping: {
  (keep: O.Option<number>): (offset: number) => WindowInput
  (offset: number, keep: O.Option<number>): WindowInput
} = dual(2, (offset: number, keep: O.Option<number>): WindowInput =>
  WindowInput.make({ offset, viewport: 630, overscan: 10, keep })
)
const input = (offset: number) => inputKeeping(offset, O.none())

describe("which lines a long body draws", () => {
  it("draws every line of 500 or fewer, and a window of more", () => {
    expect(virtualFrom).toBe(500)
    expect(isWindowed(155)).toBe(false)
    expect(isWindowed(500)).toBe(false)
    expect(isWindowed(501)).toBe(true)
    expect(isWindowed(15_035)).toBe(true)
  })

  it("adds the heights up from the top", () => {
    expect(lineTops([37, 37, 20])).toEqual([0, 37, 74, 94])
    expect(lineTops([])).toEqual([0])
  })

  it("at the top: the lines the view meets and ten more, no room above", () => {
    const window = rowWindow(long, input(0))
    // 630 pixels meet lines 0 to 17 (17 starts at 629); ten more is 27.
    expect(window.segments).toEqual([{ first: 0, last: 27, spacer: 0 }])
    expect(window.tail).toBe(total - 28 * 37)
  })

  it("in the middle: ten lines each side of the view, the room above and below held", () => {
    const window = rowWindow(long, input(300_000))
    // 300,000 is in line 8,108 (from 299,996); 300,630 in line 8,125.
    expect(window.segments).toEqual([{ first: 8_098, last: 8_135, spacer: 8_098 * 37 }])
    expect(window.tail).toBe(total - 8_136 * 37)
  })

  it("past the end: held at the last lines, no room below", () => {
    const window = rowWindow(long, input(total + 5_000))
    expect(window.segments).toEqual([{ first: 15_024, last: 15_034, spacer: 15_024 * 37 }])
    expect(window.tail).toBe(0)
  })

  it("keeps the focused line drawn at its place, as a run of its own when it lies apart", () => {
    const below = rowWindow(long, inputKeeping(0, O.some(9_000)))
    expect(below.segments).toEqual([
      { first: 0, last: 27, spacer: 0 },
      { first: 9_000, last: 9_000, spacer: (9_000 - 28) * 37 }
    ])
    expect(below.tail).toBe(total - 9_001 * 37)
    const above = rowWindow(long, inputKeeping(300_000, O.some(2)))
    expect(above.segments).toEqual([
      { first: 2, last: 2, spacer: 2 * 37 },
      { first: 8_098, last: 8_135, spacer: (8_098 - 3) * 37 }
    ])
    // Beside the run, it joins it.
    expect(rowWindow(long, inputKeeping(0, O.some(28))).segments).toEqual([{ first: 0, last: 28, spacer: 0 }])
    // Inside it, nothing changes.
    expect(rowWindow(long, inputKeeping(0, O.some(5)))).toEqual(rowWindow(long, input(0)))
  })

  it("draws nothing of no lines", () => {
    expect(rowWindow(lineTops([]), input(0))).toEqual({ segments: [], tail: 0 })
  })

  it("lists the lines a window draws", () => {
    expect(drawnLines(rowWindow(long, inputKeeping(0, O.some(40))))).toEqual([...A.range(0, 27), 40])
  })

  it("compares windows by their runs and rooms", () => {
    expect(sameWindow(rowWindow(long, input(0)), rowWindow(long, input(10)))).toBe(true)
    expect(sameWindow(rowWindow(long, input(0)), rowWindow(long, input(40)))).toBe(false)
  })
})

describe("the view in steps", () => {
  it("rounds the view out to whole steps of 148 pixels (four lines)", () => {
    expect(scrollBand({ top: 0, height: 630 }, 148)).toEqual({ offset: 0, viewport: 5 * 148 + 148 })
    expect(scrollBand({ top: 147, height: 630 }, 148)).toEqual({ offset: 0, viewport: 888 })
    expect(scrollBand({ top: 148, height: 630 }, 148)).toEqual({ offset: 148, viewport: 888 })
    // A scroll past the top (an elastic bounce) reads as the top.
    expect(scrollBand({ top: -30, height: 630 }, 148).offset).toBe(0)
  })
})

describe("the measured heights", () => {
  it("takes the median distance from one row's top to the next, per kind", () => {
    const measured = measuredPitch(estimatedPitch, [
      { kind: "Item", pitch: 36.5 },
      { kind: "Item", pitch: 37 },
      { kind: "Item", pitch: 37 },
      { kind: "Group", pitch: 41 }
    ])
    expect(measured).toEqual(LinePitch.make({ item: 37, group: 41 }))
    expect(heightOf(measured, "Group")).toBe(41)
    expect(heightOf(measured, "Item")).toBe(37)
  })

  it("keeps a kind's height while no row of it is drawn", () => {
    expect(measuredPitch(LinePitch.make({ item: 37, group: 40 }), [{ kind: "Item", pitch: 38 }])).toEqual(
      LinePitch.make({ item: 38, group: 40 })
    )
  })
})
