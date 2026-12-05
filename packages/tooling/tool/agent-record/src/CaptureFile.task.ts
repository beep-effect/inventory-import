/**
 * Bounded reads of append-only evidence, stopping at complete lines.
 *
 * @packageDocumentation
 */

import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { ByteRange, Cursor } from "@beep/agent-record-model/Evidence"
import { Chunk } from "@beep/agent-record-model/SourceReader"

const window = 16 * 1024 * 1024
const newline = 0x0a

/** The last newline's index, if the bytes hold one. */
const lastNewline = (bytes: Uint8Array): O.Option<number> => {
  // A typed array, which effect/Array does not take: the last newline found by walking back from the end.
  let at = bytes.length - 1
  while (at >= 0 && bytes[at] !== newline) at -= 1
  return at >= 0 ? O.some(at) : O.none()
}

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
      Chunk.make({ cursor: ByteRange.make({ from, to: from + at + 1 }), bytes: got.subarray(0, at + 1) })
    )
  )
})
