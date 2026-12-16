/**
 * The archive a workbook is: what the first bytes say the file is, and the passes over its parts with Effect's zip
 * reader. Both the reader and `archiveOf` use the same zip codec. The reader goes through local headers in order
 * and never reads the central directory, so one path met twice is refused: Excel would open the entry the
 * directory names, and a file could otherwise show two readers two workbooks. Caps are counted as bytes are
 * inflated, never taken from the sizes a file declares.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Bytes from "effect/Bytes"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Zip from "effect/encoding/Zip"

import { FileType } from "@beep/schema/FileType"

import type { XlsxContainer } from "../XlsxDiagnostic.schema.ts"
import { DamagedArchive, DuplicatePart, LimitExceeded, XlsxFatal } from "../XlsxDiagnostic.schema.ts"
import type { XlsxReadOptions } from "../XlsxOptions.schema.ts"

/** A byte cap as a safe numeric comparison bound.
 *
 * @category converting
 */
export const bytesOf = (size: ByteSize.ByteSize): number =>
  O.getOrElse(ByteSize.toNumber(size), () => Number.MAX_SAFE_INTEGER)

/** A finding that stops a read, as the failure of an engine step.
 *
 * @category constructors
 */
export const stop = (finding: XlsxFatal["finding"]): XlsxFatal => XlsxFatal.make({ finding })

const hasMagic = (input: { readonly bytes: Uint8Array; readonly prefix: ReadonlyArray<number> }): boolean =>
  A.every(input.prefix, (byte, index) => input.bytes[index] === byte)

/** A name as an OLE directory writes it: UTF-16LE, which read byte for byte puts a NUL after each letter. */
const wide = (name: string): string =>
  A.join(
    Iterable.map(name, (letter) => `${letter}\u0000`),
    ""
  )

const zipMagic = [0x50, 0x4b, 0x03, 0x04]
const oleMagic = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

/** Classifies a ZIP by its recognizable part names, in precedence order. */
const zipContainer = (holds: (name: string) => boolean): XlsxContainer => {
  if (holds("xl/workbook.xml")) return holds("vbaProject.bin") ? "MacroWorkbook" : "Workbook"
  if (holds("xl/workbook.bin")) return "BinaryWorkbook"
  if (holds("opendocument.spreadsheet")) return "OpenDocument"
  if (holds("word/document.xml")) return "Word"
  return "OtherZip"
}

/** What a file is, from its first bytes and the names inside. Reads no part.
 *
 * @category getters
 */
export const sniffContainer = (bytes: Uint8Array): XlsxContainer => {
  const zip = hasMagic({ bytes, prefix: zipMagic })
  if (!zip && !hasMagic({ bytes, prefix: oleMagic })) return "NotAnArchive"
  // The names inside are searched for in the bytes read as one-byte characters, which the engine does natively.
  const text = new TextDecoder("latin1").decode(bytes)
  const holds = (name: string): boolean => Str.includes(name)(text)
  if (zip) return zipContainer(holds)
  if (holds(wide("EncryptedPackage"))) return "Encrypted"
  if (holds(wide("Workbook")) || holds(wide("Book"))) return "LegacyXls"
  return "OtherOle"
}

const damaged = (error: Zip.ZipError): XlsxFatal =>
  stop(DamagedArchive.make({ damage: error.kind, reason: Str.slice(0, 255)(error.message) }))

const entriesOf = (bytes: Uint8Array) => Stream.make(bytes).pipe(Stream.pipeThroughChannel(Zip.decode()))

/**
 * The first pass: every part inflated and counted against the caps, every path checked for a repeat, and the parts
 * `keep` asks for held. A part that is not kept is inflated and let go.
 *
 * @category programs
 */
export const census = Effect.fnUntraced(function* (input: {
  readonly bytes: Uint8Array
  readonly limits: XlsxReadOptions["limits"]
  readonly keep: (path: string) => boolean
}): Effect.fn.Return<
  { readonly paths: ReadonlyArray<string>; readonly kept: HashMap.HashMap<string, Uint8Array> },
  XlsxFatal
> {
  const { limits, keep } = input
  const maxPartBytes = bytesOf(limits.maxPartBytes)
  const maxInflatedBytes = bytesOf(limits.maxInflatedBytes)
  const seen = MutableHashSet.empty<string>()
  let inflated = 0
  const parts = yield* entriesOf(input.bytes).pipe(
    Stream.mapError(damaged),
    Stream.filter((entry) => !FileType.is.Directory(entry.header.type)),
    Stream.mapEffect((entry) => {
      const path = entry.header.path
      if (MutableHashSet.has(seen, path))
        return Effect.fail(stop(DuplicatePart.make({ path: Str.slice(0, 1024)(path) })))
      MutableHashSet.add(seen, path)
      if (MutableHashSet.size(seen) > limits.maxParts)
        return Effect.fail(stop(LimitExceeded.make({ limit: "Parts", path: "" })))
      const wanted = keep(path)
      let size = 0
      return entry.body.pipe(
        Stream.mapError(damaged),
        Stream.filterEffect((chunk) => {
          size += chunk.length
          inflated += chunk.length
          if (size > maxPartBytes) {
            return Effect.fail(stop(LimitExceeded.make({ limit: "PartBytes", path: Str.slice(0, 1024)(path) })))
          }
          if (inflated > maxInflatedBytes) {
            return Effect.fail(stop(LimitExceeded.make({ limit: "InflatedBytes", path: Str.slice(0, 1024)(path) })))
          }
          return Effect.succeed(wanted)
        }),
        Stream.runCollect,
        Effect.map((chunks) => ({ path, bytes: wanted ? O.some(Bytes.concat(chunks)) : O.none() }))
      )
    }),
    Stream.runCollect
  )
  return {
    paths: A.map(parts, (part) => part.path),
    kept: HashMap.fromIterable(
      A.getSomes(A.map(parts, ({ path, bytes }) => O.map(bytes, (body) => [path, body] as const)))
    )
  }
})

/** A later pass: the named parts held, every other part skipped. The census has already counted them all.
 *
 * @category programs
 */
export const collect = Effect.fnUntraced(function* (input: {
  readonly bytes: Uint8Array
  readonly wanted: (path: string) => boolean
}): Effect.fn.Return<HashMap.HashMap<string, Uint8Array>, XlsxFatal> {
  return yield* entriesOf(input.bytes).pipe(
    Stream.mapError(damaged),
    Stream.mapEffect((entry) => {
      if (FileType.is.Directory(entry.header.type) || !input.wanted(entry.header.path)) return Effect.succeedNone
      return entry.body.pipe(
        Stream.mapError(damaged),
        Stream.runCollect,
        Effect.map((chunks) =>
          O.some({
            path: entry.header.path,
            bytes: Bytes.concat(chunks)
          })
        )
      )
    }),
    Stream.filterMap(Filter.fromPredicateOption(identity)),
    Stream.runFold(HashMap.empty<string, Uint8Array>, (kept, { path, bytes }) => HashMap.set(kept, path, bytes))
  )
})

/**
 * The parts `wanted` asks for, each as its path and the stream of its inflated bytes, in the order the archive holds
 * them. A body must be read before the next part is pulled, which `Stream.flatMap` and `Stream.mapEffect` do.
 *
 * @category programs
 */
export const bodiesOf = (input: { readonly bytes: Uint8Array; readonly wanted: (path: string) => boolean }) =>
  entriesOf(input.bytes).pipe(
    Stream.mapError(damaged),
    Stream.filter((entry) => FileType.is.File(entry.header.type) && input.wanted(entry.header.path)),
    Stream.map((entry) => ({ path: entry.header.path, body: Stream.mapError(entry.body, damaged) }))
  )
