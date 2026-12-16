/**
 * Hand-built PDF and PPM bytes for the PDF tools tests: classic cross-reference files, incremental updates, cairo-style
 * object and cross-reference streams, and small P6 rasters with ink where a test wants it.
 *
 * @packageDocumentation
 */

import * as NodeZlib from "node:zlib"

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

const encoder = new TextEncoder()
const latin1 = new TextDecoder("latin1")

/** The bytes of a text, one byte a character for ASCII text. */
export const ascii = (text: string): Uint8Array => encoder.encode(text)

/** Byte runs joined end to end. */
export const concatBytes = (parts: ReadonlyArray<Uint8Array>): Uint8Array => {
  const out = new Uint8Array(A.reduce(parts, 0, (total, part) => total + part.length))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/** A stream object's body: its dictionary, then its data between `stream` and `endstream`. */
export const streamBody = (stream: { readonly dict: string; readonly data: Uint8Array }): Uint8Array =>
  concatBytes([ascii(`${stream.dict}\nstream\n`), stream.data, ascii("\nendstream")])

const bodyBytes = (body: Uint8Array | string): Uint8Array => (P.isString(body) ? ascii(body) : body)

const objectBytes = (object: { readonly number: number; readonly body: Uint8Array | string }): Uint8Array =>
  concatBytes([ascii(`${object.number} 0 obj\n`), bodyBytes(object.body), ascii("\nendobj\n")])

const xrefOffset = (offset: number): string => Str.padStart(10, "0")(`${offset}`)

/** A PDF 1.6 file with a classic cross-reference table: object 1 is the catalog, then the bodies in order. */
export const craftPdf = (bodies: ReadonlyArray<Uint8Array | string>): Uint8Array => {
  const header = ascii("%PDF-1.6\n")
  const objects = A.map(bodies, (body, index) => objectBytes({ number: index + 1, body }))
  const offsets: Array<number> = []
  let offset = header.length
  for (const object of objects) {
    offsets.push(offset)
    offset += object.length
  }
  const xref = A.join(
    [
      "xref",
      `0 ${objects.length + 1}`,
      "0000000000 65535 f ",
      ...A.map(offsets, (at) => `${xrefOffset(at)} 00000 n `),
      "trailer",
      `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
      "startxref",
      `${offset}`,
      "%%EOF",
      ""
    ],
    "\n"
  )
  return concatBytes([header, ...objects, ascii(xref)])
}

/** The catalog, the page tree and one Letter page whose contents are object 4. */
export const pageObjects: ReadonlyArray<string> = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>"
]

const firstMatch =
  (pattern: RegExp) =>
  (text: string): string =>
    Str.replace(new RegExp(`^[\\s\\S]*?${pattern.source}[\\s\\S]*$|^[\\s\\S]*$`), "$1")(text)

/** A file with one object redefined by an incremental update appended after it. */
export const appendIncrementalUpdate = (update: {
  readonly pdf: Uint8Array
  readonly objectNumber: number
  readonly body: Uint8Array
}): Uint8Array => {
  const text = latin1.decode(update.pdf)
  const previous = firstMatch(/startxref\s+(\d+)\s+%%EOF\s*$/)(text)
  const size = firstMatch(/\/Size (\d+)/)(text)
  const object = objectBytes({ number: update.objectNumber, body: update.body })
  const xref = A.join(
    [
      "xref",
      `${update.objectNumber} 1`,
      `${xrefOffset(update.pdf.length)} 00000 n `,
      "trailer",
      `<< /Size ${size} /Root 1 0 R /Prev ${previous} >>`,
      "startxref",
      `${update.pdf.length + object.length}`,
      "%%EOF",
      ""
    ],
    "\n"
  )
  return concatBytes([update.pdf, object, ascii(xref)])
}

/** One entry of a `/W [1 4 2]` cross-reference stream: its type, offset or object stream, and generation or index. */
const xrefW142Entry = (entry: readonly [number, number, number]): ReadonlyArray<number> => {
  const [type, offsetOrObjStm, generationOrIndex] = entry
  return [
    type,
    (offsetOrObjStm >>> 24) & 0xff,
    (offsetOrObjStm >>> 16) & 0xff,
    (offsetOrObjStm >>> 8) & 0xff,
    offsetOrObjStm & 0xff,
    (generationOrIndex >>> 8) & 0xff,
    generationOrIndex & 0xff
  ]
}

/** A cairo-style PDF 1.5: top-level objects, packed objects in one object stream, and a cross-reference stream. */
export interface CairoStylePdf {
  readonly topLevel: ReadonlyArray<Uint8Array | string>
  readonly packed: ReadonlyArray<string>
  readonly shapeObjStm: (zlib: Uint8Array) => Uint8Array
  readonly shapeXref: (zlib: Uint8Array) => Uint8Array
}

const objectStreamHead = (stream: { readonly packed: ReadonlyArray<string>; readonly firstPacked: number }): string => {
  const { firstPacked } = stream
  const offsets: Array<string> = []
  let at = 0
  for (const [index, body] of stream.packed.entries()) {
    offsets.push(`${firstPacked + index} ${at}`)
    at += body.length + 1
  }
  return `${A.join(offsets, " ")} `
}

/** The bytes of a cairo-style PDF whose object stream has an indirect `/Length`, packed objects before it. */
export const craftCairoStyleXrefStreamPdf = (cairo: CairoStylePdf): Uint8Array => {
  const objStmNumber = cairo.topLevel.length + 1
  const lengthNumber = objStmNumber + 1 + cairo.packed.length
  const xrefNumber = lengthNumber + 1
  const firstPacked = objStmNumber + 1
  const head = objectStreamHead({ packed: cairo.packed, firstPacked })
  const objStmData = cairo.shapeObjStm(NodeZlib.deflateSync(ascii(`${head}${A.join(cairo.packed, "\n")}\n`)))
  const bodies: ReadonlyArray<readonly [number, Uint8Array | string]> = [
    ...A.map(cairo.topLevel, (body, index) => [index + 1, body] as const),
    [
      objStmNumber,
      streamBody({
        dict: `<< /Type /ObjStm /N ${cairo.packed.length} /First ${head.length} /Length ${lengthNumber} 0 R /Filter /FlateDecode >>`,
        data: objStmData
      })
    ],
    [lengthNumber, `${objStmData.length}`]
  ]
  const header = ascii("%PDF-1.5\n")
  const written: Array<Uint8Array> = [header]
  const entries: Array<number> = [...xrefW142Entry([0, 0, 0xffff])]
  let offset = header.length
  for (const [number, body] of bodies) {
    if (number === lengthNumber) {
      for (const [index] of cairo.packed.entries()) entries.push(...xrefW142Entry([2, objStmNumber, index]))
    }
    const object = objectBytes({ number, body })
    entries.push(...xrefW142Entry([1, offset, 0]))
    written.push(object)
    offset += object.length
  }
  entries.push(...xrefW142Entry([1, offset, 0]))
  const xrefData = cairo.shapeXref(NodeZlib.deflateSync(Uint8Array.from(entries)))
  written.push(
    concatBytes([
      ascii(`${xrefNumber} 0 obj\n`),
      streamBody({
        dict: `<< /Type /XRef /Size ${xrefNumber + 1} /W [1 4 2] /Root 1 0 R /Length ${xrefData.length} /Filter /FlateDecode >>`,
        data: xrefData
      }),
      ascii(`\nendobj\nstartxref\n${offset}\n%%EOF\n`)
    ])
  )
  return concatBytes(written)
}

/** A white P6 raster of a size with black pixels at the given points. */
export const whitePpmInkedAt = (raster: {
  readonly width: number
  readonly height: number
  readonly inked: ReadonlyArray<readonly [number, number]>
}): Uint8Array => {
  const { width, height } = raster
  const pixels = new Uint8Array(width * height * 3).fill(255)
  for (const [x, y] of raster.inked) pixels.fill(0, (y * width + x) * 3, (y * width + x) * 3 + 3)
  return concatBytes([ascii(`P6\n${width} ${height}\n255\n`), pixels])
}

/** A 6 x 4 raster with a 3 x 3 black square, one gray pixel and one red pixel, and a comment in its header. */
export const blackSquareGrayAndRedPixelPpm: Uint8Array = (() => {
  const width = 6
  const height = 4
  const pixels = new Uint8Array(width * height * 3).fill(255)
  const paint = (pixel: readonly [number, number, number, number, number]): void => {
    const [x, y, r, g, b] = pixel
    pixels.set([r, g, b], (y * width + x) * 3)
  }
  for (let y = 1; y <= 3; y += 1) {
    for (let x = 1; x <= 3; x += 1) paint([x, y, 0, 0, 0])
  }
  paint([5, 0, 128, 128, 128])
  paint([5, 3, 255, 0, 0])
  return concatBytes([ascii(`P6\n# comment\n${width} ${height}\n255\n`), pixels])
})()
