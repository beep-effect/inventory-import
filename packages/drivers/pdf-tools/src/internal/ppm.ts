/**
 * Binary PPM (P6) decoding and page measurement: the header a raster opens with, and the ink bounds, purity counts and
 * largest all-ink square of its pixels.
 *
 * @packageDocumentation
 */

import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"

import { PdfToolsError } from "../PdfTools.errors.ts"
import { PixelBox, RasterMetrics } from "../PdfToolsModels.schema.ts"

const HASH = 0x23
const NEWLINE = 0x0a
const ZERO = 0x30
const NINE = 0x39
const LETTER_P = 0x50
const DIGIT_6 = 0x36
const MAX_CHANNEL = 255

/** A raster's bytes and a position in them. */
interface Cursor {
  readonly bytes: Uint8Array
  readonly at: number
}

/**
 * The byte at a position, 0 past the end.
 *
 * @category getters
 */
export const byteAt = (cursor: Cursor): number => {
  const byte = cursor.bytes[cursor.at]
  return P.isNumber(byte) ? byte : 0
}

const parseFailure = (message: string): PdfToolsError => PdfToolsError.make({ reason: "Parse", message })

const isWhitespace = (byte: number): boolean => byte === 0x20 || byte === NEWLINE || byte === 0x0d || byte === 0x09

const isDigit = (byte: number): boolean => Num.between(byte, { minimum: ZERO, maximum: NINE })

const skipComment = (cursor: Cursor): number => {
  let at = cursor.at
  while (at < cursor.bytes.length && byteAt({ bytes: cursor.bytes, at }) !== NEWLINE) at += 1
  return at
}

const skipWhitespaceAndComments = (cursor: Cursor): number => {
  let at = cursor.at
  while (at < cursor.bytes.length) {
    const byte = byteAt({ bytes: cursor.bytes, at })
    if (!isWhitespace(byte) && byte !== HASH) return at
    at = byte === HASH ? skipComment({ bytes: cursor.bytes, at }) : at + 1
  }
  return at
}

/** A decimal number read from the header, and the position after it. */
interface HeaderNumber {
  readonly value: number
  readonly next: number
}

const readNumber = (cursor: Cursor): Result.Result<HeaderNumber, PdfToolsError> => {
  const start = skipWhitespaceAndComments(cursor)
  let at = start
  let value = 0
  while (at < cursor.bytes.length && isDigit(byteAt({ bytes: cursor.bytes, at }))) {
    value = value * 10 + (byteAt({ bytes: cursor.bytes, at }) - ZERO)
    at += 1
  }
  return at === start ? Result.fail(parseFailure("Malformed PPM header.")) : Result.succeed({ value, next: at })
}

/**
 * The size of a raster and where its pixels start.
 *
 * @category models
 */
export interface P6Header {
  readonly width: number
  readonly height: number
  readonly offset: number
}

const checkMagic = (bytes: Uint8Array): Result.Result<Uint8Array, PdfToolsError> =>
  byteAt({ bytes, at: 0 }) === LETTER_P && byteAt({ bytes, at: 1 }) === DIGIT_6
    ? Result.succeed(bytes)
    : Result.fail(parseFailure("Expected a binary PPM (P6) header."))

const checkPixels = (header: P6Header & { readonly bytes: Uint8Array }): Result.Result<P6Header, PdfToolsError> =>
  header.bytes.length < header.offset + header.width * header.height * 3
    ? Result.fail(parseFailure("PPM raster is shorter than its header declares."))
    : Result.succeed({ width: header.width, height: header.height, offset: header.offset })

/**
 * Parse the P6 header: `P6 <width> <height> <maxval>` with optional `#` comments, then one whitespace byte before the
 * pixel data.
 *
 * @category converting
 */
export const parseP6Header = (bytes: Uint8Array): Result.Result<P6Header, PdfToolsError> =>
  Result.gen(function* () {
    yield* checkMagic(bytes)
    const width = yield* readNumber({ bytes, at: 2 })
    const height = yield* readNumber({ bytes, at: width.next })
    const maxval = yield* readNumber({ bytes, at: height.next })
    if (maxval.value !== MAX_CHANNEL) {
      return yield* Result.fail(parseFailure(`Unsupported PPM maxval ${maxval.value}; expected 255.`))
    }
    return yield* checkPixels({ bytes, width: width.value, height: height.value, offset: maxval.next + 1 })
  })

/** The red, green and blue channels of one pixel. */
interface Rgb {
  readonly r: number
  readonly g: number
  readonly b: number
}

const rgbAt = (cursor: Cursor): Rgb => ({
  r: byteAt(cursor),
  g: byteAt({ bytes: cursor.bytes, at: cursor.at + 1 }),
  b: byteAt({ bytes: cursor.bytes, at: cursor.at + 2 })
})

/**
 * Rec. 601 luma of one pixel, 0 to 255.
 *
 * @category getters
 */
export const rec601Luma = (pixel: Rgb): number => (pixel.r * 299 + pixel.g * 587 + pixel.b * 114) / 1000

/**
 * Whether the pixel at a position is ink: its luma at or below the threshold.
 *
 * @category predicates
 */
export const isInkAt = (pixel: Cursor & { readonly blackThreshold: number }): boolean =>
  rec601Luma(rgbAt(pixel)) <= pixel.blackThreshold

// The running counts of a measurement, one slot each, kept in a typed array so the scan writes no object per pixel.
const MIN_X = 0
const MIN_Y = 1
const MAX_X = 2
const MAX_Y = 3
const INK = 4
const IMPURE = 5
const CHROMA = 6
const LARGEST = 7

/** The value in one slot of a tally, 0 for a slot it lacks. */
const slotOf =
  (tally: Float64Array) =>
  (index: number): number => {
    const value = tally[index]
    return P.isNumber(value) ? value : 0
  }

const isChroma = (pixel: Rgb): boolean => pixel.r !== pixel.g || pixel.g !== pixel.b

const isPureGray = (pixel: Rgb): boolean => pixel.r === 0 || pixel.r === MAX_CHANNEL

/** A pixel being counted into a tally. */
interface Counted {
  readonly tally: Float64Array
  readonly pixel: Rgb
}

const countPurity = (counted: Counted): void => {
  const slot = slotOf(counted.tally)
  if (isChroma(counted.pixel)) {
    counted.tally[CHROMA] = slot(CHROMA) + 1
    counted.tally[IMPURE] = slot(IMPURE) + 1
  } else if (!isPureGray(counted.pixel)) {
    counted.tally[IMPURE] = slot(IMPURE) + 1
  }
}

/** One ink pixel counted into a tally: where it is and the side of the all-ink square ending at it. */
interface InkPixel {
  readonly tally: Float64Array
  readonly x: number
  readonly y: number
  readonly side: number
}

const countInk = (ink: InkPixel): void => {
  const slot = slotOf(ink.tally)
  ink.tally[INK] = slot(INK) + 1
  ink.tally[MIN_X] = Math.min(slot(MIN_X), ink.x)
  ink.tally[MAX_X] = Math.max(slot(MAX_X), ink.x)
  ink.tally[MIN_Y] = Math.min(slot(MIN_Y), ink.y)
  ink.tally[MAX_Y] = Math.max(slot(MAX_Y), ink.y)
  ink.tally[LARGEST] = Math.max(slot(LARGEST), ink.side)
}

/** One row of a scan: the raster, where the row starts, and the square sides of this row and the one above. */
interface RowScan {
  readonly bytes: Uint8Array
  readonly rowStart: number
  readonly y: number
  readonly previous: Uint16Array
  readonly current: Uint16Array
  readonly tally: Float64Array
  readonly blackThreshold: number
}

/** The square side stored at one column of a row, 0 past its end. */
const sideOf =
  (sides: Uint16Array) =>
  (x: number): number => {
    const side = sides[x]
    return P.isNumber(side) ? side : 0
  }

/** The side of the largest all-ink square whose bottom-right corner is a pixel of a row. */
const largestInkSquareSideAt =
  (row: RowScan) =>
  (x: number): number =>
    Math.min(sideOf(row.previous)(x), sideOf(row.previous)(x + 1), sideOf(row.current)(x)) + 1

/** Count one pixel of a row into the tally and record its square side. */
const measurePixel =
  (row: RowScan) =>
  (x: number): void => {
    const pixel = rgbAt({ bytes: row.bytes, at: row.rowStart + x * 3 })
    countPurity({ tally: row.tally, pixel })
    const side = rec601Luma(pixel) <= row.blackThreshold ? largestInkSquareSideAt(row)(x) : 0
    row.current[x + 1] = side
    if (side > 0) countInk({ tally: row.tally, x, y: row.y, side })
  }

const measureRow = (row: RowScan): void => {
  const width = row.current.length - 1
  const measure = measurePixel(row)
  for (let x = 0; x < width; x += 1) measure(x)
}

const inkBoxOf = (tally: Float64Array): O.Option<PixelBox> => {
  const slot = slotOf(tally)
  return slot(MAX_X) < 0
    ? O.none()
    : PixelBox.makeOption({
        minX: slot(MIN_X),
        minY: slot(MIN_Y),
        maxX: slot(MAX_X),
        maxY: slot(MAX_Y)
      })
}

/**
 * A raster to measure: its bytes, the resolution it was rendered at, and the ink threshold.
 *
 * @category models
 */
export interface MeasureInput {
  readonly bytes: Uint8Array
  readonly dpi: number
  readonly blackThreshold: number
}

const scanRows = (input: MeasureInput & { readonly header: P6Header; readonly tally: Float64Array }): void => {
  const { width, height, offset } = input.header
  let previous = new Uint16Array(width + 1)
  let current = new Uint16Array(width + 1)
  for (let y = 0; y < height; y += 1) {
    const rowStart = offset + y * width * 3
    measureRow({
      bytes: input.bytes,
      rowStart,
      y,
      previous,
      current,
      tally: input.tally,
      blackThreshold: input.blackThreshold
    })
    const swap = previous
    previous = current
    current = swap
    current.fill(0)
  }
}

/**
 * Measure the ink bounds, purity counts, and the largest all-ink square of a P6 raster.
 *
 * @category getters
 */
export const measureP6 = (input: MeasureInput): Result.Result<RasterMetrics, PdfToolsError> =>
  Result.map(parseP6Header(input.bytes), (header) => {
    const tally = new Float64Array(8)
    tally[MIN_X] = header.width
    tally[MIN_Y] = header.height
    tally[MAX_X] = -1
    tally[MAX_Y] = -1
    scanRows({ bytes: input.bytes, dpi: input.dpi, blackThreshold: input.blackThreshold, header, tally })
    const slot = slotOf(tally)
    return RasterMetrics.make({
      width: header.width,
      height: header.height,
      dpi: input.dpi,
      inkBox: inkBoxOf(tally),
      inkPixels: slot(INK),
      impurePixels: slot(IMPURE),
      chromaPixels: slot(CHROMA),
      largestBlackSquare: slot(LARGEST)
    })
  })
