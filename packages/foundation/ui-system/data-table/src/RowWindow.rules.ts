/**
 * Which lines a long body draws, pure: past a threshold, only the lines near the view and the one the grid's focus is
 * on, each run of them with the room above it held by a spacer, so the body scrolls as if every line were drawn. The
 * lines' heights are measured on screen, per kind; the view is rounded out to whole steps, so the window is worked out
 * again a few lines at a time rather than at each pixel scrolled.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { virtualFrom } from "./RowWindow.data.ts"
import type { BodyLineKind, WindowInput } from "./values/RowWindow.value.ts"
import { LinePitch, RowSegment, RowWindow, ScrollBand } from "./values/RowWindow.value.ts"

/**
 * Whether a body of `count` lines draws only a window of them.
 *
 * @category predicates
 */
export const isWindowed = (count: number): boolean => count > virtualFrom

/**
 * How tall a line is taken to be until one is measured: 36 pixels of cell and the 1 pixel line under it, as both kinds
 * of row measured at 1440 by 900.
 *
 * @category constants
 */
export const estimatedPitch: LinePitch = LinePitch.make({ item: 37, group: 37 })

/**
 * The height of a line of `kind` at `pitch`.
 *
 * @category getters
 */
export const heightOf: {
  /**
   * Data-last: the kind of line first, for a pipe from the pitch.
   *
   * **Example** (An item's row)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { heightOf } from "@inventory/data-table/RowWindow.rules"
   * import { LinePitch } from "@inventory/data-table/values/RowWindow.value"
   *
   * pipe(LinePitch.make({ item: 33, group: 41 }), heightOf("Item")) // => 33
   * ```
   */
  (kind: BodyLineKind): (pitch: LinePitch) => number
  /**
   * Data-first: the pitch and the kind of line.
   *
   * **Example** (A group's row)
   *
   * ```ts
   * import { heightOf } from "@inventory/data-table/RowWindow.rules"
   * import { LinePitch } from "@inventory/data-table/values/RowWindow.value"
   *
   * heightOf(LinePitch.make({ item: 33, group: 41 }), "Group") // => 41
   * ```
   */
  (pitch: LinePitch, kind: BodyLineKind): number
} = dual(2, (pitch: LinePitch, kind: BodyLineKind): number => (kind === "Group" ? pitch.group : pitch.item))

/**
 * Each line's top from the body's top, and the body's whole height last: `heights.length + 1` numbers, the first 0.
 *
 * @category getters
 */
export const lineTops = (heights: ReadonlyArray<number>): ReadonlyArray<number> =>
  A.scan(heights, 0, (top, height) => top + Num.max(0, height))

// The line whose span holds `y` (its top at or above `y`, its bottom below), clamped to the lines there are.
const lineAt: {
  (y: number): (tops: ReadonlyArray<number>) => number
  (tops: ReadonlyArray<number>, y: number): number
} = dual(2, (tops: ReadonlyArray<number>, y: number): number => {
  const count = tops.length - 1
  let low = 0
  let high = count - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (A.getUnsafe(tops, middle) <= y) low = middle
    else high = middle - 1
  }
  return low
})

/**
 * The lines to draw of a body whose line tops are `tops` (`lineTops`), for a view `view.offset` pixels into it and
 * `view.viewport` tall: every line the view meets, `view.overscan` more on each side, and the line `view.keep`
 * wherever it is, as a run of its own when it lies apart (beside the run it joins it). Each run carries the room above
 * it; `tail` is the room below the last. A view past either end is held at it. No lines, no runs.
 *
 * **Details**
 *
 * Decided (a long list is windowed by a rule of our own): the window is this pure rule driven by atoms, not
 * `@tanstack/react-virtual`, so no table state lives in React hooks and the grid's keys and the tests read the rule
 * directly.
 *
 * @category constructors
 */
export const rowWindow: {
  /**
   * Data-last: the view first, for a pipe from the line tops.
   *
   * **Example** (Keep the focused line drawn far below the view)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { drawnLines, lineTops, rowWindow } from "@inventory/data-table/RowWindow.rules"
   * import { WindowInput } from "@inventory/data-table/values/RowWindow.value"
   *
   * const view = WindowInput.make({ offset: 0, viewport: 60, overscan: 0, keep: O.some(9) })
   * drawnLines(pipe(lineTops([30, 30, 30, 30, 30, 30, 30, 30, 30, 30]), rowWindow(view))) // => [0, 1, 9]
   * ```
   */
  (view: WindowInput): (tops: ReadonlyArray<number>) => RowWindow
  /**
   * Data-first: the line tops and the view.
   *
   * **Example** (Draw the lines the view meets and one more each side)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { drawnLines, lineTops, rowWindow } from "@inventory/data-table/RowWindow.rules"
   * import { WindowInput } from "@inventory/data-table/values/RowWindow.value"
   *
   * const tops = lineTops([30, 30, 30, 30, 30, 30, 30, 30, 30, 30])
   * const window = rowWindow(tops, WindowInput.make({ offset: 60, viewport: 60, overscan: 1, keep: O.none() }))
   * drawnLines(window) // => [1, 2, 3, 4]
   * window.tail // => 150
   * ```
   */
  (tops: ReadonlyArray<number>, view: WindowInput): RowWindow
} = dual(2, (tops: ReadonlyArray<number>, view: WindowInput): RowWindow => {
  const count = tops.length - 1
  if (count <= 0) return RowWindow.make({ segments: [], tail: 0 })
  const total = A.getUnsafe(tops, count)
  const start = Num.clamp(view.offset, { minimum: 0, maximum: total })
  const end = start + Num.max(0, view.viewport)
  const seen = { first: lineAt(tops, start), last: Num.max(lineAt(tops, start), lineAt(tops, end - 1e-6)) }
  const near = {
    first: Num.max(0, seen.first - view.overscan),
    last: Num.min(count - 1, seen.last + view.overscan)
  }
  const kept = O.filter(view.keep, (line) => line >= 0 && line < count)
  const runs: ReadonlyArray<{ readonly first: number; readonly last: number }> = O.match(kept, {
    onNone: () => [near],
    onSome: (line) =>
      line < near.first - 1
        ? [{ first: line, last: line }, near]
        : line > near.last + 1
          ? [near, { first: line, last: line }]
          : [{ first: Num.min(near.first, line), last: Num.max(near.last, line) }]
  })
  const placed = A.mapAccum(runs, 0, (above, run) => [
    A.getUnsafe(tops, run.last + 1),
    RowSegment.make({ first: run.first, last: run.last, spacer: A.getUnsafe(tops, run.first) - above })
  ])
  return RowWindow.make({ segments: placed[1], tail: total - placed[0] })
})

/**
 * The lines a window draws, in order.
 *
 * @category getters
 */
export const drawnLines = (window: RowWindow): ReadonlyArray<number> =>
  A.flatMap(window.segments, (segment) => A.range(segment.first, segment.last))

/**
 * The span of the body a view shows, rounded out to whole steps of `step` pixels: a view from `top`, `height` tall,
 * starts at or after `offset` and ends at or before `offset + viewport`, and the span changes only when the view moved
 * by about a step.
 *
 * @category constructors
 */
export const scrollBand: {
  /**
   * Data-last: the step first, for a pipe from each scroll position.
   *
   * **Example** (Round the first screen out)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { scrollBand } from "@inventory/data-table/RowWindow.rules"
   * import { ScrollBand } from "@inventory/data-table/values/RowWindow.value"
   *
   * pipe({ top: 0, height: 250 }, scrollBand(100)) // => ScrollBand.make({ offset: 0, viewport: 400 })
   * ```
   */
  (step: number): (view: { readonly top: number; readonly height: number }) => ScrollBand
  /**
   * Data-first: the view and the step.
   *
   * **Example** (A view part way down)
   *
   * ```ts
   * import { scrollBand } from "@inventory/data-table/RowWindow.rules"
   * import { ScrollBand } from "@inventory/data-table/values/RowWindow.value"
   *
   * scrollBand({ top: 130, height: 500 }, 100) // => ScrollBand.make({ offset: 100, viewport: 600 })
   * ```
   */
  (view: { readonly top: number; readonly height: number }, step: number): ScrollBand
} = dual(2, (view: { readonly top: number; readonly height: number }, step: number): ScrollBand => {
  const size = Num.max(1, step)
  return ScrollBand.make({
    offset: Math.floor(Num.max(0, view.top) / size) * size,
    viewport: (Math.ceil(Num.max(0, view.height) / size) + 1) * size
  })
})

const median = (values: ReadonlyArray<number>): O.Option<number> => {
  const sorted = A.sort(values, Num.Order)
  return A.get(sorted, Math.floor(sorted.length / 2))
}

/**
 * The line pitch measured from the rows drawn: for each kind, the median of the distances from one drawn row's top to
 * the next row's; a kind with no row drawn keeps the pitch it had.
 *
 * @category combinators
 */
export const measuredPitch: {
  /**
   * Data-last: the measured rows first, for a pipe from the pitch held.
   *
   * **Example** (No group row drawn keeps the group's pitch)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { measuredPitch } from "@inventory/data-table/RowWindow.rules"
   * import { LinePitch } from "@inventory/data-table/values/RowWindow.value"
   *
   * const held = LinePitch.make({ item: 33, group: 41 })
   * pipe(held, measuredPitch([{ kind: "Item", pitch: 36 }])) // => LinePitch.make({ item: 36, group: 41 })
   * ```
   */
  (samples: ReadonlyArray<{ readonly kind: BodyLineKind; readonly pitch: number }>): (now: LinePitch) => LinePitch
  /**
   * Data-first: the pitch held and the measured rows.
   *
   * **Example** (Take the median of the rows measured)
   *
   * ```ts
   * import { measuredPitch } from "@inventory/data-table/RowWindow.rules"
   * import { LinePitch } from "@inventory/data-table/values/RowWindow.value"
   *
   * const samples = [
   *   { kind: "Item", pitch: 34 },
   *   { kind: "Item", pitch: 36 },
   *   { kind: "Item", pitch: 35 }
   * ] as const
   * measuredPitch(LinePitch.make({ item: 33, group: 41 }), samples) // => LinePitch.make({ item: 35, group: 41 })
   * ```
   */
  (now: LinePitch, samples: ReadonlyArray<{ readonly kind: BodyLineKind; readonly pitch: number }>): LinePitch
} = dual(
  2,
  (now: LinePitch, samples: ReadonlyArray<{ readonly kind: BodyLineKind; readonly pitch: number }>): LinePitch => {
    const of = (kind: BodyLineKind) =>
      median(
        A.map(
          A.filter(samples, (sample) => sample.kind === kind && sample.pitch > 0),
          (sample) => sample.pitch
        )
      )
    // Each pitch measured is laid over the one held.
    const withItem = of("Item").pipe(
      O.match({
        onNone: () => now,
        onSome: (item) => Struct.assign(now, { item })
      })
    )
    return of("Group").pipe(
      O.match({
        onNone: () => withItem,
        onSome: (group) => Struct.assign(withItem, { group })
      }),
      (fields) => LinePitch.make(fields)
    )
  }
)

/**
 * Whether two windows draw the same runs over the same rooms.
 *
 * @category predicates
 */
export const sameWindow: {
  /**
   * Data-last: one window first, for a check asked of each next window.
   *
   * **Example** (Skip a redraw that changes nothing)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { lineTops, rowWindow, sameWindow } from "@inventory/data-table/RowWindow.rules"
   * import { WindowInput } from "@inventory/data-table/values/RowWindow.value"
   *
   * const tops = lineTops([30, 30, 30])
   * const view = WindowInput.make({ offset: 0, viewport: 60, overscan: 0, keep: O.none() })
   * const unchanged = sameWindow(rowWindow(tops, view))
   * unchanged(rowWindow(tops, view)) // => true
   * ```
   */
  (that: RowWindow): (self: RowWindow) => boolean
  /**
   * Data-first: the two windows.
   *
   * **Example** (Two windows over different lines)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { lineTops, rowWindow, sameWindow } from "@inventory/data-table/RowWindow.rules"
   * import { WindowInput } from "@inventory/data-table/values/RowWindow.value"
   *
   * const tops = lineTops([30, 30, 30, 30, 30])
   * const at = (offset: number) => rowWindow(tops, WindowInput.make({ offset, viewport: 30, overscan: 0, keep: O.none() }))
   * sameWindow(at(0), at(90)) // => false
   * ```
   */
  (self: RowWindow, that: RowWindow): boolean
} = dual(
  2,
  (self: RowWindow, that: RowWindow): boolean =>
    self.tail === that.tail &&
    A.makeEquivalence(
      (a: RowSegment, b: RowSegment) => a.first === b.first && a.last === b.last && a.spacer === b.spacer
    )(self.segments, that.segments)
)
