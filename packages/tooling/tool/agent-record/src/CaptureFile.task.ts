/**
 * Bounded reads of append-only evidence, stopping at complete lines.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"
import * as Digest from "effect/crypto/Digest"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { Sha256 } from "@beep/agent-record-model/Common"
import { ByteRange, Cursor } from "@beep/agent-record-model/Evidence"
import { Chunk } from "@beep/agent-record-model/SourceReader"
import { UnknownValue } from "@beep/schema/Wire"

import { FileProof } from "./FileReadings.schema.ts"
import { lastNewline } from "./LineEnds.rules.ts"

const window = 16 * 1024 * 1024

/**
 * The byte offset a read of appended evidence starts from: where the last byte cursor ended, or the file's start when
 * nothing was captured as bytes before.
 *
 * @category getters
 */
export const bytesCaptured = (after: O.Option<Cursor>): number =>
  after.pipe(
    O.filter(Cursor.guards.Bytes),
    O.map((cursor) => cursor.to),
    O.getOrElse(() => 0)
  )

/**
 * Read new whole lines from the last captured offset.
 *
 * **Details**
 *
 * The chunk is the last one when it was read to the end that the file had at the start of this read.
 *
 * @category programs
 */
export const readLines = Effect.fn("CaptureFile.readLines")(function* (at: {
  readonly file: string
  readonly from: number
}): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const { file, from } = at
  const unreadable = SourceUnreadable.fromError(file)
  const size = yield* fs
    .stat(file)
    .pipe(Effect.mapBoth({ onFailure: unreadable, onSuccess: (info) => Number(ByteSize.toBigInt(info.size)) }))
  if (size < from) {
    return yield* SourceUnreadable.make({
      file,
      reason: `it holds ${size} bytes, fewer than the ${from} already captured, so it was not only appended to`
    })
  }
  const readFrom = (length: number) =>
    fs.open(file).pipe(
      Effect.flatMap((handle) => handle.readAlloc(length, { position: BigInt(from) })),
      Effect.scoped,
      Effect.mapError(unreadable)
    )
  const first = yield* readFrom(Math.min(window, size - from))
  // A line longer than the window is read whole: a window with no newline is read on to the end of the file.
  const bytes = yield* O.match(first, {
    onNone: () => Effect.succeed(O.none<Uint8Array>()),
    onSome: (got) =>
      O.isNone(lastNewline(got)) && got.length < size - from ? readFrom(size - from) : Effect.succeedSome(got)
  })
  return O.flatMap(bytes, (got) =>
    O.map(lastNewline(got), (at) =>
      Chunk.make({
        cursor: ByteRange.make({ from, to: from + at + 1 }),
        bytes: got.subarray(0, at + 1),
        isLast: got.length >= size - from
      })
    )
  )
})

/**
 * What proves that a file still begins with all that it held at some time.
 *
 * **Details**
 *
 * The file is hashed in windows, and the hashes together once more, because one can be larger than fits in memory. The
 * size decides where the windows end, so a file that was only added to since gives the same hash.
 *
 * @category programs
 */
export const proofOf = Effect.fn("CaptureFile.proofOf")(function* (at: {
  readonly file: string
  /** How many of its first bytes count, and all that it holds now where nothing is given. */
  readonly size?: ByteSize.ByteSize
}): Effect.fn.Return<FileProof, SourceUnreadable, FileSystem.FileSystem | Digest.Digest> {
  const fs = yield* FileSystem.FileSystem
  const digest = yield* Digest.Digest
  const { file } = at
  const unreadable = SourceUnreadable.fromError(file)
  const held = yield* O.match(O.fromUndefinedOr(at.size), {
    onNone: () => fs.stat(file).pipe(Effect.mapBoth({ onFailure: unreadable, onSuccess: (info) => info.size })),
    onSome: Effect.succeed
  })
  const size = Number(ByteSize.toBigInt(held))
  const hashOf = (bytes: Uint8Array) => digest.digestHex(Digest.sha256, bytes).pipe(Effect.mapError(unreadable))
  const hashes = yield* Effect.forEach(
    A.makeBy(Math.max(1, Math.ceil(size / window)), (nth) => nth * window),
    (from) =>
      readRange({ file, from, to: Math.min(size, from + window) }).pipe(
        Effect.map(O.getOrElse(() => new Uint8Array())),
        Effect.flatMap(hashOf)
      ),
    { concurrency: 1 }
  )
  const hash = yield* hashOf(new TextEncoder().encode(A.join(hashes, "\n")))
  return FileProof.make({ size: held, hash: Sha256.make(hash) })
})

/**
 * The bytes of a file from one offset to another, or as many of them as it holds.
 *
 * @category programs
 */
export const readRange = Effect.fn("CaptureFile.readRange")(function* (at: {
  readonly file: string
  readonly from: number
  readonly to: number
}): Effect.fn.Return<O.Option<Uint8Array>, SourceUnreadable, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs.open(at.file).pipe(
    Effect.flatMap((handle) => handle.readAlloc(at.to - at.from, { position: BigInt(at.from) })),
    Effect.scoped,
    Effect.mapError(SourceUnreadable.fromError(at.file))
  )
})

/** What stands after a file's last newline, if anything does: a writer that was stopped leaves a line without its end. */
const readRest = Effect.fn("CaptureFile.readRest")(function* (at: {
  readonly file: string
  readonly from: number
}): Effect.fn.Return<O.Option<Uint8Array>, SourceUnreadable, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* Effect.gen(function* () {
    const { size } = yield* fs.stat(at.file)
    const length = Number(ByteSize.toBigInt(size)) - at.from
    if (length <= 0) return O.none<Uint8Array>()
    const handle = yield* fs.open(at.file)
    return yield* handle.readAlloc(length, { position: BigInt(at.from) })
  }).pipe(Effect.scoped, Effect.mapError(SourceUnreadable.fromError(at.file)))
})

const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)

/**
 * The whole of a file in pieces that end with a line, and at last what stands after its last newline.
 *
 * **When to use**
 *
 * Use it to judge a file by all that it holds. A line that was cut off is judged as any other.
 *
 * @see {@link readLines} for capture, which goes on from where it stopped
 * @see {@link readPiecesFrom} for the rest of a file after an offset
 * @category programs
 */
export const readPieces = (file: string): Stream.Stream<string, SourceUnreadable, FileSystem.FileSystem> =>
  readPiecesFrom({ file, from: 0 }).pipe(Stream.map(({ lines }) => lines))

/**
 * Some lines of a file, and the offset right after the last one that has its end
 *
 * @category models
 */
export interface Piece {
  readonly lines: string
  readonly end: number
}

/**
 * What a file holds after an offset at which a line begins, in pieces that end with a line, and at last what stands
 * after its last newline.
 *
 * @see {@link readPieces} for the whole of a file
 * @category programs
 */
export const readPiecesFrom = ({
  file,
  from: start
}: {
  readonly file: string
  readonly from: number
}): Stream.Stream<Piece, SourceUnreadable, FileSystem.FileSystem> =>
  Stream.paginate(
    start,
    Effect.fnUntraced(function* (
      from: number
    ): Effect.fn.Return<readonly [ReadonlyArray<Piece>, O.Option<number>], SourceUnreadable, FileSystem.FileSystem> {
      const whole = yield* readLines({ file, from })
      if (O.isSome(whole)) {
        const { bytes, cursor } = whole.value
        const end = bytesCaptured(O.some(cursor))
        return [[{ lines: decoded(bytes), end }], O.some(end)]
      }
      const rest = yield* readRest({ file, from })
      return [
        rest.pipe(
          O.map((bytes) => ({ lines: decoded(bytes), end: from })),
          O.toArray
        ),
        O.none()
      ]
    })
  )

/**
 * A row read from a capture's SQLite store with each named JSON column decoded to its value; a column whose text is
 * no JSON, and every other column, is kept as it was read.
 *
 * @category converting
 */
export const jsonColumnsDecoded: {
  /**
   * Data-last. Decoding the JSON columns of each row of a query.
   *
   * **Example** (Decoding the JSON columns of each row of a query)
   *
   * ```ts
   * import { jsonColumnsDecoded } from "./CaptureFile.task.ts"
   *
   * jsonColumnsDecoded(["item_json"])({ id: 1, item_json: '{"a":1}' }) // => { id: 1, item_json: { a: 1 } }
   * ```
   */
  (columns: ReadonlyArray<string>): (row: R.ReadonlyRecord<string, unknown>) => R.ReadonlyRecord<string, unknown>
  /**
   * Data-first. Decoding the JSON columns of one row.
   *
   * **Example** (Decoding the JSON columns of one row)
   *
   * ```ts
   * import { jsonColumnsDecoded } from "./CaptureFile.task.ts"
   *
   * jsonColumnsDecoded({ id: 1, error_json: "not json" }, ["error_json"]) // => { id: 1, error_json: "not json" }
   * ```
   */
  (row: R.ReadonlyRecord<string, unknown>, columns: ReadonlyArray<string>): R.ReadonlyRecord<string, unknown>
} = dual(
  2,
  (row: R.ReadonlyRecord<string, unknown>, columns: ReadonlyArray<string>): R.ReadonlyRecord<string, unknown> =>
    R.map(row, (value, key) =>
      A.contains(columns, key) ? O.getOrElse(UnknownValue.FromJson.decodeUnknownOption(value), () => value) : value
    )
)
