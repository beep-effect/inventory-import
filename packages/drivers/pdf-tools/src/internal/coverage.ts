/**
 * Raster ink-coverage comparison between two binary PPM (P6) pages: how much of the base page's ink the marked page's
 * dilated ink covers.
 *
 * @packageDocumentation
 */

import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"

import type { PdfToolsError } from "../PdfTools.errors.ts"
import { InkCoverage } from "../PdfToolsModels.schema.ts"
import { isInkAt, parseP6Header } from "./ppm.ts"

/** Which pixels of a raster are ink, one byte each, and how many. */
interface InkMask {
  readonly width: number
  readonly height: number
  readonly ink: Uint8Array
  readonly count: number
}

/** A raster's bytes and the luma at or below which a pixel is ink. */
interface InkInput {
  readonly bytes: Uint8Array
  readonly blackThreshold: number
}

const inkMask = (input: InkInput): Result.Result<InkMask, PdfToolsError> =>
  Result.map(parseP6Header(input.bytes), ({ width, height, offset }) => {
    const ink = new Uint8Array(width * height)
    let count = 0
    for (let p = 0; p < width * height; p += 1) {
      if (isInkAt({ bytes: input.bytes, at: offset + p * 3, blackThreshold: input.blackThreshold })) {
        ink[p] = 1
        count += 1
      }
    }
    return { width, height, ink, count }
  })

/** Whether a pixel of a mask is ink, false past its end. */
const isMarked =
  (ink: Uint8Array) =>
  (index: number): boolean => {
    const value = ink[index]
    return P.isNumber(value) && value === 1
  }

/** One ink pixel whose neighbourhood a dilation pass marks. */
interface RunAt {
  readonly out: Uint8Array
  readonly mask: InkMask
  readonly x: number
  readonly y: number
  readonly radius: number
}

const markRowRun = (run: RunAt): void => {
  const from = Math.max(0, run.x - run.radius)
  const to = Math.min(run.mask.width - 1, run.x + run.radius)
  run.out.fill(1, run.y * run.mask.width + from, run.y * run.mask.width + to + 1)
}

const markColumnRun = (run: RunAt): void => {
  const from = Math.max(0, run.y - run.radius)
  const to = Math.min(run.mask.height - 1, run.y + run.radius)
  for (let t = from; t <= to; t += 1) run.out[t * run.mask.width + run.x] = 1
}

/** One pass of a separable square dilation: each ink pixel marks a run around it along one axis. */
interface DilationPass {
  readonly mask: InkMask
  readonly radius: number
  readonly markRun: (run: RunAt) => void
}

const separableDilationPass = (pass: DilationPass): Uint8Array => {
  const { mask, radius } = pass
  const out = new Uint8Array(mask.width * mask.height)
  const inked = isMarked(mask.ink)
  for (let p = 0; p < mask.width * mask.height; p += 1) {
    if (inked(p)) pass.markRun({ out, mask, x: p % mask.width, y: Math.floor(p / mask.width), radius })
  }
  return out
}

/** Grow a mask's ink by a radius in every direction. */
const squareDilate = (dilation: { readonly mask: InkMask; readonly radius: number }): InkMask => {
  const { mask, radius } = dilation
  if (radius <= 0) return mask
  const rows = separableDilationPass({ mask, radius, markRun: markRowRun })
  const rowMask: InkMask = { width: mask.width, height: mask.height, ink: rows, count: mask.count }
  const ink = separableDilationPass({ mask: rowMask, radius, markRun: markColumnRun })
  return { width: mask.width, height: mask.height, ink, count: mask.count }
}

/** Base ink pixels that fall on dilated marked ink. */
const coveredCount = (masks: { readonly base: InkMask; readonly marked: InkMask }): number => {
  const { base, marked } = masks
  const baseInk = isMarked(base.ink)
  const markedInk = isMarked(marked.ink)
  let covered = 0
  for (let y = 0; y < Math.min(base.height, marked.height); y += 1) {
    for (let x = 0; x < Math.min(base.width, marked.width); x += 1) {
      if (baseInk(y * base.width + x) && markedInk(y * marked.width + x)) covered += 1
    }
  }
  return covered
}

/**
 * Two rasters to compare, the dilation of the marked one, and the ink threshold of both.
 *
 * @category models
 */
export interface CoverageInput {
  readonly base: Uint8Array
  readonly marked: Uint8Array
  readonly dilatePx: number
  readonly blackThreshold: number
}

/**
 * Compare two P6 rasters with zero offset from the top-left corner. Base ink outside the marked raster's extent counts
 * as uncovered.
 *
 * @category getters
 */
export const inkCoverageOf = (input: CoverageInput): Result.Result<InkCoverage, PdfToolsError> =>
  Result.gen(function* () {
    const base = yield* inkMask({ bytes: input.base, blackThreshold: input.blackThreshold })
    const markedInk = yield* inkMask({ bytes: input.marked, blackThreshold: input.blackThreshold })
    const covered = coveredCount({ base, marked: squareDilate({ mask: markedInk, radius: input.dilatePx }) })
    return InkCoverage.make({
      baseInkPixels: base.count,
      coveredPixels: covered,
      markedInkPixels: markedInk.count,
      // Covered ink is part of the base ink, so a page with none divides 0 by 1 and reads as 0.
      coverage: Num.divideUnsafe(covered, Num.max(base.count, 1))
    })
  })
