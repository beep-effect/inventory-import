/**
 * The archive a workbook is: what the first bytes say the file is, and the passes over its parts with Effect's zip
 * reader. This file reads with `effect/encoding/Zip` and internal/writer.ts writes with it; nothing else imports it. The reader goes through local headers in order
 * and never reads the central directory, so one path met twice is refused: Excel would open the entry the
 * directory names, and a file could otherwise show two readers two workbooks. Caps are counted as bytes are
 * inflated, never taken from the sizes a file declares.
 *
 * @packageDocumentation
 */

import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Zip from "effect/encoding/Zip"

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

const startsWith: {
  (prefix: ReadonlyArray<number>): (bytes: Uint8Array) => boolean
  (bytes: Uint8Array, prefix: ReadonlyArray<number>): boolean
} = dual(2, (bytes: Uint8Array, prefix: ReadonlyArray<number>): boolean => {
  for (let i = 0; i < prefix.length; i += 1) if (bytes[i] !== prefix[i]) return false
  return true
})

/** A name as an OLE directory writes it: UTF-16LE, which read byte for byte puts a NUL after each letter. */
const wide = (name: string): string => {
  let out = ""
  for (const letter of name) out += `${letter}\u0000`
  return out
}

const zipMagic = [0x50, 0x4b, 0x03, 0x04]
const oleMagic = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

/** What a file is, from its first bytes and the names inside. Reads no part.
 *
 * @category getters
 */
export const sniffContainer = (bytes: Uint8Array): XlsxContainer => {
  const zip = startsWith(bytes, zipMagic)
  if (!zip && !startsWith(bytes, oleMagic)) return "NotAnArchive"
  // The names inside are searched for in the bytes read as one-byte characters, which the engine does natively.
  const text = new TextDecoder("latin1").decode(bytes)
  const holds = (name: string): boolean => Str.includes(name)(text)
  if (zip) {
    if (holds("xl/workbook.xml")) return holds("vbaProject.bin") ? "MacroWorkbook" : "Workbook"
    if (holds("xl/workbook.bin")) return "BinaryWorkbook"
    if (holds("opendocument.spreadsheet")) return "OpenDocument"
    if (holds("word/document.xml")) return "Word"
    return "OtherZip"
  }
  if (holds(wide("EncryptedPackage"))) return "Encrypted"
  if (holds(wide("Workbook")) || holds(wide("Book"))) return "LegacyXls"
  return "OtherOle"
}

const damaged = (error: Zip.ZipError): XlsxFatal =>
  stop(DamagedArchive.make({ damage: error.kind, reason: Str.slice(0, 255)(error.message) }))

const entriesOf = (bytes: Uint8Array) => Stream.make(bytes).pipe(Stream.pipeThroughChannel(Zip.decode()))

const joined: {
  (length: number): (chunks: ReadonlyArray<Uint8Array>) => Uint8Array
  (chunks: ReadonlyArray<Uint8Array>, length: number): Uint8Array
} = dual(2, (chunks: ReadonlyArray<Uint8Array>, length: number): Uint8Array => {
  const out = new Uint8Array(length)
  let at = 0
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.length
  }
  return out
})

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
  const paths: Array<string> = []
  const seen = MutableHashSet.empty<string>()
  const kept = MutableHashMap.empty<string, Uint8Array>()
  let inflated = 0
  yield* entriesOf(input.bytes).pipe(
    Stream.mapError(damaged),
    Stream.mapEffect((entry) => {
      const path = entry.header.path
      if (entry.header.type === "Directory") return Effect.void
      if (MutableHashSet.has(seen, path))
        return Effect.fail(stop(DuplicatePart.make({ path: Str.slice(0, 1024)(path) })))
      MutableHashSet.add(seen, path)
      paths.push(path)
      if (paths.length > limits.maxParts) return Effect.fail(stop(LimitExceeded.make({ limit: "Parts", path: "" })))
      const held: Array<Uint8Array> = []
      const wanted = keep(path)
      let size = 0
      return entry.body.pipe(
        Stream.mapError(damaged),
        Stream.mapEffect((chunk) => {
          size += chunk.length
          inflated += chunk.length
          if (size > maxPartBytes) {
            return Effect.fail(stop(LimitExceeded.make({ limit: "PartBytes", path: Str.slice(0, 1024)(path) })))
          }
          if (inflated > maxInflatedBytes) {
            return Effect.fail(stop(LimitExceeded.make({ limit: "InflatedBytes", path: Str.slice(0, 1024)(path) })))
          }
          if (wanted) held.push(chunk)
          return Effect.void
        }),
        Stream.runDrain,
        Effect.map(() => {
          if (wanted) MutableHashMap.set(kept, path, joined(held, size))
        })
      )
    }),
    Stream.runDrain
  )
  return { paths, kept: HashMap.fromIterable(kept) }
})

/** A later pass: the named parts held, every other part skipped. The census has already counted them all.
 *
 * @category programs
 */
export const collect = Effect.fnUntraced(function* (input: {
  readonly bytes: Uint8Array
  readonly wanted: (path: string) => boolean
}): Effect.fn.Return<HashMap.HashMap<string, Uint8Array>, XlsxFatal> {
  const kept = MutableHashMap.empty<string, Uint8Array>()
  yield* entriesOf(input.bytes).pipe(
    Stream.mapError(damaged),
    Stream.mapEffect((entry) => {
      const path = entry.header.path
      if (entry.header.type === "Directory" || !input.wanted(path)) return Effect.void
      const held: Array<Uint8Array> = []
      let size = 0
      return entry.body.pipe(
        Stream.mapError(damaged),
        Stream.runForEachArray((chunks) =>
          Effect.sync(() => {
            for (const chunk of chunks) {
              held.push(chunk)
              size += chunk.length
            }
          })
        ),
        Effect.map(() => {
          MutableHashMap.set(kept, path, joined(held, size))
        })
      )
    }),
    Stream.runDrain
  )
  return HashMap.fromIterable(kept)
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
    Stream.filter((entry) => entry.header.type === "File" && input.wanted(entry.header.path)),
    Stream.map((entry) => ({ path: entry.header.path, body: Stream.mapError(entry.body, damaged) }))
  )
