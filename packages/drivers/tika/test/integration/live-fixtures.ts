/**
 * Byte fixtures the opt-in live lane feeds to a real Tika Server.
 *
 * **Details**
 *
 * Every payload is generated at run time, so no binary file is committed: plain text, Markdown, HTML, XHTML and RTF
 * as text, a one-page PDF with a computed cross-reference table, a 1x1 PNG with computed chunk checksums, a minimal
 * DOCX package, and a legacy Word 6/95 document inside a hand-written OLE2 compound file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { zipSync, zlibSync } from "fflate"

const textEncoder = new TextEncoder()

/** The words every live fixture carries, which each extraction must give back. */
export const liveMarker = "hello live tika corpus"

const crcTable: ReadonlyArray<number> = A.makeBy(
  256,
  (index) =>
    A.reduce(A.range(0, 7), index, (value) => ((value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1)) >>> 0
)

const crc32 = (bytes: Uint8Array): number =>
  (A.reduce(bytes, 0xffffffff, (crc, byte) => A.getUnsafe(crcTable, (crc ^ byte) & 0xff) ^ (crc >>> 8)) ^
    0xffffffff) >>>
  0

const concatBytes = (chunks: ReadonlyArray<Uint8Array>): Uint8Array =>
  Uint8Array.from(A.flatMap(chunks, (chunk) => A.fromIterable(chunk)))

const uint32 = (value: number): Uint8Array => {
  const bytes = new Uint8Array(4)
  new DataView(bytes.buffer).setUint32(0, value, false)
  return bytes
}

const pngChunk = (chunk: { readonly data: Uint8Array; readonly type: string }): Uint8Array => {
  const typed = concatBytes([textEncoder.encode(chunk.type), chunk.data])
  return concatBytes([uint32(chunk.data.length), typed, uint32(crc32(typed))])
}

/** Plain text carrying the marker. */
export const livePlainText = textEncoder.encode(`${liveMarker}\n`)

/** Markdown carrying the marker. */
export const liveMarkdown = textEncoder.encode(`# Live Tika\n\n${liveMarker}\n`)

/** HTML carrying the marker. */
export const liveHtml = textEncoder.encode(
  `<!doctype html><html><head><title>Live Tika</title></head><body><p>${liveMarker}</p></body></html>`
)

/** XHTML carrying the marker. */
export const liveXhtml = textEncoder.encode(
  '<?xml version="1.0" encoding="UTF-8"?>' +
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Live Tika</title></head>' +
    `<body><p>${liveMarker}</p></body></html>`
)

/** RTF carrying the marker. */
export const liveRtf = textEncoder.encode(`{\\rtf1\\ansi\\deff0 {\\fonttbl{\\f0 Helvetica;}}\\f0 ${liveMarker}\\par}`)

const pdfObjects = (content: string): ReadonlyArray<string> => [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
  `<< /Length ${textEncoder.encode(content).length} >>\nstream\n${content}endstream`,
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
]

/** A structurally valid one-page PDF whose text layer carries the marker, with a computed cross-reference table. */
export const makeLivePdf = (): Uint8Array => {
  const objects = pdfObjects(`BT /F1 24 Tf 20 100 Td (${liveMarker}) Tj ET\n`)
  const header: readonly [string, ReadonlyArray<number>] = ["%PDF-1.4\n", A.empty<number>()]
  const [body, offsets] = A.reduce(
    objects,
    header,
    ([pdf, seen], object, index): readonly [string, ReadonlyArray<number>] => [
      `${pdf}${index + 1} 0 obj\n${object}\nendobj\n`,
      A.append(seen, textEncoder.encode(pdf).length)
    ]
  )
  const entries = A.join(
    A.map(offsets, (offset) => `${pipe(`${offset}`, Str.padStart(10, "0"))} 00000 n \n`),
    ""
  )
  const size = objects.length + 1
  return textEncoder.encode(
    `${body}xref\n0 ${size}\n0000000000 65535 f \n${entries}` +
      `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${textEncoder.encode(body).length}\n%%EOF\n`
  )
}

/** A valid 1x1 truecolor PNG with computed chunk checksums. */
export const makeLivePng = (): Uint8Array =>
  concatBytes([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk({ data: concatBytes([uint32(1), uint32(1), new Uint8Array([8, 2, 0, 0, 0])]), type: "IHDR" }),
    pngChunk({ data: zlibSync(new Uint8Array([0, 0xff, 0x00, 0x00])), type: "IDAT" }),
    pngChunk({ data: new Uint8Array(0), type: "IEND" })
  ])

/** A minimal WordprocessingML package whose one paragraph carries the marker, its entries stored uncompressed. */
export const makeLiveDocx = (): Uint8Array =>
  zipSync(
    {
      "[Content_Types].xml": textEncoder.encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          "</Types>"
      ),
      "_rels/.rels": textEncoder.encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Target="word/document.xml" ' +
          'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"/>' +
          "</Relationships>"
      ),
      "word/document.xml": textEncoder.encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
          `<w:body><w:p><w:r><w:t>${liveMarker}</w:t></w:r></w:p></w:body></w:document>`
      )
    },
    { level: 0 }
  )

const cfbSectorSize = 512
const cfbFreeSector = 0xffffffff
const cfbEndOfChain = 0xfffffffe
const cfbFatSector = 0xfffffffd
const cfbDirectoryEntrySize = 128
const cfbMiniStreamCutoff = 4096

interface CfbStream {
  readonly data: Uint8Array
  readonly name: string
}

interface CfbDirectoryEntry {
  readonly childId: number
  readonly name: string
  readonly objectType: number
  readonly rightSiblingId: number
  readonly startSector: number
  readonly streamSize: number
}

interface PlacedStream {
  readonly startSector: number
  readonly stream: CfbStream
}

const cfbSectorsFor = (byteLength: number): number => Math.ceil(byteLength / cfbSectorSize)

const emptyDirectoryEntry: CfbDirectoryEntry = {
  childId: cfbFreeSector,
  name: "",
  objectType: 0,
  rightSiblingId: cfbFreeSector,
  startSector: cfbFreeSector,
  streamSize: 0
}

const cfbDirectoryEntry = (input: CfbDirectoryEntry): Uint8Array => {
  const entry = new Uint8Array(cfbDirectoryEntrySize)
  const view = new DataView(entry.buffer)
  A.forEach(
    A.makeBy(input.name.length, (index) => index),
    (index) =>
      pipe(
        input.name,
        Str.charCodeAt(index),
        O.map((code) => view.setUint16(index * 2, code, true))
      )
  )
  view.setUint16(0x40, Str.isEmpty(input.name) ? 0 : (input.name.length + 1) * 2, true)
  view.setUint8(0x42, input.objectType)
  view.setUint8(0x43, 1)
  view.setUint32(0x44, cfbFreeSector, true)
  view.setUint32(0x48, input.rightSiblingId, true)
  view.setUint32(0x4c, input.childId, true)
  view.setUint32(0x74, input.startSector, true)
  view.setUint32(0x78, input.streamSize, true)
  return entry
}

const placeStreams = (streams: ReadonlyArray<CfbStream>): readonly [number, ReadonlyArray<PlacedStream>] =>
  A.mapAccum(streams, 0, (cursor, stream) => [
    cursor + cfbSectorsFor(stream.data.length),
    { startSector: cursor, stream }
  ])

// The smallest count of FAT sectors whose entries also cover the FAT sectors themselves: fatSector + n <= n * 128.
const fatSectorCountFor = (fatSector: number): number => Math.max(1, Math.ceil(fatSector / (cfbSectorSize / 4 - 1)))

const writeChain = (chain: { readonly count: number; readonly start: number; readonly view: DataView }): void =>
  A.forEach(
    A.makeBy(chain.count, (index) => index),
    (index) =>
      chain.view.setUint32(
        (chain.start + index) * 4,
        index + 1 === chain.count ? cfbEndOfChain : chain.start + index + 1,
        true
      )
  )

const directoryEntries = (placed: ReadonlyArray<PlacedStream>): ReadonlyArray<CfbDirectoryEntry> => [
  {
    childId: A.isReadonlyArrayEmpty(placed) ? cfbFreeSector : 1,
    name: "Root Entry",
    objectType: 5,
    rightSiblingId: cfbFreeSector,
    startSector: cfbEndOfChain,
    streamSize: 0
  },
  ...A.map(placed, ({ startSector, stream }, index) => ({
    childId: cfbFreeSector,
    name: stream.name,
    objectType: 2,
    rightSiblingId: index + 2 > placed.length ? cfbFreeSector : index + 2,
    startSector,
    streamSize: stream.data.length
  }))
]

const cfbHeader = (layout: {
  readonly directorySector: number
  readonly fatSector: number
  readonly fatSectorCount: number
}): Uint8Array => {
  const header = new Uint8Array(cfbSectorSize)
  const view = new DataView(header.buffer)
  header.set(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 0)
  view.setUint16(0x18, 0x003e, true)
  view.setUint16(0x1a, 0x0003, true)
  view.setUint16(0x1c, 0xfffe, true)
  view.setUint16(0x1e, 0x0009, true)
  view.setUint16(0x20, 0x0006, true)
  view.setUint32(0x2c, layout.fatSectorCount, true)
  view.setUint32(0x30, layout.directorySector, true)
  view.setUint32(0x38, cfbMiniStreamCutoff, true)
  view.setUint32(0x3c, cfbEndOfChain, true)
  view.setUint32(0x44, cfbEndOfChain, true)
  A.forEach(
    A.makeBy(109, (index) => index),
    (index) =>
      view.setUint32(0x4c + index * 4, index < layout.fatSectorCount ? layout.fatSector + index : cfbFreeSector, true)
  )
  return header
}

const makeCompoundFile = (streams: ReadonlyArray<CfbStream>): Uint8Array => {
  const [directorySector, placed] = placeStreams(streams)
  const directorySectorCount = Math.ceil((placed.length + 1) / 4)
  const fatSector = directorySector + directorySectorCount
  const fatSectorCount = fatSectorCountFor(fatSector)

  const fat = new Uint8Array(fatSectorCount * cfbSectorSize).fill(0xff)
  const fatView = new DataView(fat.buffer)
  A.forEach(placed, ({ startSector, stream }) =>
    writeChain({ count: cfbSectorsFor(stream.data.length), start: startSector, view: fatView })
  )
  writeChain({ count: directorySectorCount, start: directorySector, view: fatView })
  A.forEach(
    A.makeBy(fatSectorCount, (index) => index),
    (index) => fatView.setUint32((fatSector + index) * 4, cfbFatSector, true)
  )

  const named = directoryEntries(placed)
  const directory = concatBytes(
    A.map(
      A.appendAll(
        named,
        A.take(A.replicate(emptyDirectoryEntry, directorySectorCount * 4), directorySectorCount * 4 - named.length)
      ),
      cfbDirectoryEntry
    )
  )

  const body = new Uint8Array((fatSector + fatSectorCount) * cfbSectorSize)
  A.forEach(placed, ({ startSector, stream }) => body.set(stream.data, startSector * cfbSectorSize))
  body.set(directory, directorySector * cfbSectorSize)
  body.set(fat, fatSector * cfbSectorSize)

  return concatBytes([cfbHeader({ directorySector, fatSector, fatSectorCount }), body])
}

const zeroFilledFibBytes = 0x200
const fontTableInsideZeroedFib = 0x180

const hwpfOldAbsoluteFibOffsets = {
  cbMac: 0x40,
  ccpText: 0x54,
  cslw: 0x3e,
  csw: 0x20,
  fcMac: 0x1c,
  fcMin: 0x18,
  fcSttbfffn: 0xd0,
  lid: 0x06,
  nFib: 0x02,
  nFibBack: 0x0c,
  wIdent: 0x00
}

const makeWordDocumentStream = (text: string): Uint8Array => {
  const body = textEncoder.encode(`${text}\r`)
  const fcMin = zeroFilledFibBytes
  const stream = new Uint8Array(Math.max(cfbMiniStreamCutoff, cfbSectorsFor(fcMin + body.length) * cfbSectorSize))
  const view = new DataView(stream.buffer)
  const fib = hwpfOldAbsoluteFibOffsets
  stream.set(body, fcMin)

  view.setUint16(fib.wIdent, 0xa5dc, true)
  view.setUint16(fib.nFib, 101, true)
  view.setUint16(fib.lid, 0x0409, true)
  view.setUint16(fib.nFibBack, 101, true)
  view.setUint32(fib.fcMin, fcMin, true)
  view.setUint32(fib.fcMac, fcMin + body.length, true)
  view.setUint16(fib.csw, 0x000e, true)
  view.setUint16(fib.cslw, 0x0016, true)
  view.setUint32(fib.cbMac, stream.length, true)
  view.setUint32(fib.ccpText, body.length, true)
  view.setUint32(fib.fcSttbfffn, fontTableInsideZeroedFib, true)

  return stream
}

/**
 * A minimal legacy Word 6/95 document carrying the marker, inside a hand-written OLE2 compound file.
 *
 * **Details**
 *
 * An `nFib` below 106 routes Apache POI down its old-document path, which reads the text straight out of the
 * `WordDocument` stream between `fcMin` and `fcMac` and needs no companion table stream.
 *
 * **Gotchas**
 *
 * The text must stay ASCII: it is encoded as UTF-8 here, but POI decodes it as cp1252.
 */
export const makeLiveDoc = (): Uint8Array =>
  makeCompoundFile([{ data: makeWordDocumentStream(liveMarker), name: "WordDocument" }])
