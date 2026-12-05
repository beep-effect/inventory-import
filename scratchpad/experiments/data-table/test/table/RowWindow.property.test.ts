/**
 * The window over any body: whatever the lines' heights, the view and the line kept, the rooms and the drawn lines add
 * up to the body's height, every line the view meets is drawn, the kept line is drawn, the runs are in order and apart,
 * and no more is drawn than the view, the overscan and the kept line need. A view rounded to steps holds the view.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { $I } from "../../internal/identity.ts"
import { drawnLines, lineTops, rowWindow, scrollBand } from "../../table/RowWindow.rules.ts"
import { LinePitch, RowSegment, RowWindow, ScrollBand, WindowInput } from "../../table/RowWindow.ts"

describe("the window as schemas", () => {
  it.each([
    ["RowSegment", RowSegment],
    ["RowWindow", RowWindow],
    ["WindowInput", WindowInput],
    ["LinePitch", LinePitch],
    ["ScrollBand", ScrollBand]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 30 })
  })
})

class Body extends S.Opaque<Body, { readonly brand: unique symbol }>()(
  S.Struct({
    heights: S.Array(S.Int.check(S.isBetween({ minimum: 1, maximum: 80 }))).check(S.isMaxLength(120)),
    offset: S.Int.check(S.isBetween({ minimum: -200, maximum: 10_000 })),
    viewport: S.Int.check(S.isBetween({ minimum: 0, maximum: 1_500 })),
    overscan: S.Int.check(S.isBetween({ minimum: 0, maximum: 6 })),
    keep: S.Option(S.Int.check(S.isBetween({ minimum: 0, maximum: 130 })))
  }).pipe($I.annotate("Body", { description: "Generated row heights and a viewport" }))
) {}

describe("a window over any body", () => {
  it.prop(
    "adds up to the body's height, covers the view, keeps its line, and draws no more than it needs",
    [Body],
    ([body]) => {
      const tops = lineTops(body.heights)
      const count = body.heights.length
      const total = A.get(tops, count).pipe(O.getOrThrow)
      const window = rowWindow(tops, WindowInput.make(body))
      const drawn = drawnLines(window)
      // The rooms and the drawn lines add up to the whole height.
      const drawnHeight = A.reduce(drawn, 0, (sum, line) => sum + A.get(body.heights, line).pipe(O.getOrThrow))
      const rooms = A.reduce(window.segments, window.tail, (sum, segment) => sum + segment.spacer)
      expect(drawnHeight + rooms).toBeCloseTo(total, 6)
      // Runs in order and apart, each inside the body.
      A.forEach(window.segments, (segment, index) => {
        expect(segment.first).toBeLessThanOrEqual(segment.last)
        expect(segment.last).toBeLessThan(count)
        if (index > 0)
          expect(segment.first).toBeGreaterThan(A.get(window.segments, index - 1).pipe(O.getOrThrow).last + 1)
      })
      if (count === 0) expect(window.segments).toEqual([])
      else {
        // Every line the view meets (held inside the body) is drawn.
        const start = Num.clamp(body.offset, { minimum: 0, maximum: total })
        const end = start + body.viewport
        A.forEach(A.range(0, count - 1), (line) => {
          const meets = A.get(tops, line).pipe(O.getOrThrow) < end && A.get(tops, line + 1).pipe(O.getOrThrow) > start
          if (meets) expect(drawn).toContain(line)
        })
        expect(drawn.length).toBeGreaterThan(0)
        // The kept line is drawn wherever the view is.
        body.keep.pipe(
          O.filter((line) => line < count),
          O.map((line) => expect(drawn).toContain(line))
        )
        // No more than the lines the view meets, the overscan each side and the kept line.
        const met = A.filter(
          A.range(0, count - 1),
          (line) => A.get(tops, line).pipe(O.getOrThrow) < end && A.get(tops, line + 1).pipe(O.getOrThrow) > start
        ).length
        expect(drawn.length).toBeLessThanOrEqual(Math.max(met, 1) + 2 * body.overscan + 1)
      }
    },
    { arbitrary: { runs: 150 } }
  )

  it.prop(
    "a view rounded to steps holds the view it was rounded from",
    [
      S.Struct({
        top: S.Int.check(S.isBetween({ minimum: -100, maximum: 600_000 })),
        height: S.Int.check(S.isBetween({ minimum: 0, maximum: 2_000 })),
        step: S.Int.check(S.isBetween({ minimum: 1, maximum: 400 }))
      })
    ],
    ([view]) => {
      const band = scrollBand(view, view.step)
      const top = Math.max(0, view.top)
      expect(band.offset).toBeLessThanOrEqual(top)
      expect(band.offset + band.viewport).toBeGreaterThanOrEqual(top + view.height)
      expect(top - band.offset).toBeLessThan(view.step)
    },
    { arbitrary: { runs: 100 } }
  )
})
