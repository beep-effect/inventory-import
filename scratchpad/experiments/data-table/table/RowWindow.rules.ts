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

import type { BodyLineKind, WindowInput } from "./RowWindow.ts"
import { LinePitch, RowSegment, RowWindow, ScrollBand } from "./RowWindow.ts"

/**
 * Decided (a list over 500 rows draws only the rows near the view): a body of more than 500 lines draws a window of
 * them; one of 500 or fewer draws every line, exactly as before, so a short list keeps every row in the document
 * (find-in-page, a screen reader's table commands).
 *
 * @category constants
 */
export const virtualFrom = 500

/**
 * Whether a body of `count` lines draws only a window of them.
 *
 * @category rules
 */
export const isWindowed = (count: number): boolean => count > virtualFrom

/**
 * The lines drawn beyond the view on each side, so a quick scroll or a key that moves a line or two finds them drawn.
 *
 * PROVISIONAL, a tuning value that was not asked: ten lines (370 pixels) are taken to cover a frame's scroll between
 * two draws.
 *
 * @category constants
 */
export const overscanLines = 10

/**
 * How many lines' height the view moves before the window is worked out again.
 *
 * @category constants
 */
export const scrollStepLines = 4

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
 * @category rules
 */
export const heightOf: {
  (kind: BodyLineKind): (pitch: LinePitch) => number
  (pitch: LinePitch, kind: BodyLineKind): number
} = dual(2, (pitch: LinePitch, kind: BodyLineKind): number => (kind === "Group" ? pitch.group : pitch.item))

/**
 * Each line's top from the body's top, and the body's whole height last: `heights.length + 1` numbers, the first 0.
 *
 * @category rules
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
    if (O.exists(A.get(tops, middle), (top) => top <= y)) low = middle
    else high = middle - 1
  }
  return low
})

/**
 * The lines to draw of a body whose line tops are `tops` (`lineTops`), for a view `options.offset` pixels into it and
 * `options.viewport` tall: every line the view meets, `options.overscan` more on each side, and the line `options.keep`
 * wherever it is, as a run of its own when it lies apart (beside the run it joins it). Each run carries the room above
 * it; `tail` is the room below the last. A view past either end is held at it. No lines, no runs.
 *
 * Decided (a long list is windowed by a rule of our own): the window is this pure rule driven by atoms, not
 * `@tanstack/react-virtual`, so no table state lives in React hooks and the grid's keys and the tests read the rule
 * directly.
 *
 * @category rules
 */
export const rowWindow: {
  (options: WindowInput): (tops: ReadonlyArray<number>) => RowWindow
  (tops: ReadonlyArray<number>, options: WindowInput): RowWindow
} = dual(2, (tops: ReadonlyArray<number>, options: WindowInput): RowWindow => {
  const count = tops.length - 1
  const height = A.last(tops)
  if (count <= 0 || O.isNone(height)) return RowWindow.make({ segments: [], tail: 0 })
  const total = height.value
  const start = Num.clamp(options.offset, { minimum: 0, maximum: total })
  const end = start + Num.max(0, options.viewport)
  const seen = { first: lineAt(tops, start), last: Num.max(lineAt(tops, start), lineAt(tops, end - 1e-6)) }
  const near = {
    first: Num.max(0, seen.first - options.overscan),
    last: Num.min(count - 1, seen.last + options.overscan)
  }
  const kept = O.filter(options.keep, (line) => line >= 0 && line < count)
  const runs: ReadonlyArray<{ readonly first: number; readonly last: number }> = O.match(kept, {
    onNone: () => [near],
    onSome: (line) =>
      line < near.first - 1
        ? [{ first: line, last: line }, near]
        : line > near.last + 1
          ? [near, { first: line, last: line }]
          : [{ first: Num.min(near.first, line), last: Num.max(near.last, line) }]
  })
  const [bottom, segments] = A.mapAccum(runs, 0, (above, run) => {
    const span = O.all([A.get(tops, run.first), A.get(tops, run.last + 1)])
    if (O.isNone(span)) return [above, O.none<RowSegment>()]
    const [top, bottom] = span.value
    return [bottom, O.some(RowSegment.make({ first: run.first, last: run.last, spacer: top - above }))]
  })
  return RowWindow.make({ segments: A.getSomes(segments), tail: total - bottom })
})

/**
 * The lines a window draws, in order.
 *
 * @category rules
 */
export const drawnLines = (window: RowWindow): ReadonlyArray<number> =>
  A.flatMap(window.segments, (segment) => A.range(segment.first, segment.last))

/**
 * The span of the body a view shows, rounded out to whole steps of `step` pixels: a view from `top`, `height` tall,
 * starts at or after `offset` and ends at or before `offset + viewport`, and the span changes only when the view moved
 * by about a step.
 *
 * @category rules
 */
export const scrollBand: {
  (step: number): (view: { readonly top: number; readonly height: number }) => ScrollBand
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
 * @category rules
 */
export const measuredPitch: {
  (samples: ReadonlyArray<{ readonly kind: BodyLineKind; readonly pitch: number }>): (now: LinePitch) => LinePitch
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
 * @category rules
 */
export const sameWindow: {
  (that: RowWindow): (self: RowWindow) => boolean
  (self: RowWindow, that: RowWindow): boolean
} = dual(
  2,
  (self: RowWindow, that: RowWindow): boolean =>
    self.tail === that.tail &&
    A.makeEquivalence(
      (a: RowSegment, b: RowSegment) => a.first === b.first && a.last === b.last && a.spacer === b.spacer
    )(self.segments, that.segments)
)
