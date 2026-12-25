/**
 * How a segment's bytes are stored: one zstd frame a segment, made after redaction and named by its own hash, so each
 * file opens by itself with any zstd reader. A segment captured before compression is stored as the bytes themselves.
 * The one thing not to break: both open through {@link unpackSegment}, because nothing in the store is ever rewritten.
 *
 * **Details**
 *
 * The same text can be stored under two hashes: plain and compressed, or by two versions of the compressor. Whether two
 * segments hold the same text is asked of the opened bytes, never of the stored hash.
 *
 * @packageDocumentation
 */

import * as NodeZlib from "node:zlib"

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as O from "effect/Option"
import * as Result from "effect/Result"

/** The four bytes a zstd frame begins with (RFC 8878). They are not valid UTF-8, so no captured text begins so; a file
 * captured whole may, when it is itself a zstd file. */
const frameStart = [0x28, 0xb5, 0x2f, 0xfd] as const

/** Whether stored bytes are a zstd frame. */
const isFrame = (stored: Uint8Array): boolean => A.every(frameStart, (byte, at) => stored[at] === byte)

/**
 * A segment's bytes as they are stored: compressed into one zstd frame.
 *
 * **Details**
 *
 * Long distance matching finds text repeated across the whole segment, which a transcript is full of: the same
 * instructions and tool lists are written again at every turn.
 *
 * @see {@link unpackSegment} for the way back
 * @category converting
 */
export const packSegment = (bytes: Uint8Array): Uint8Array =>
  NodeZlib.zstdCompressSync(bytes, {
    params: {
      [NodeZlib.constants.ZSTD_c_compressionLevel]: 9,
      [NodeZlib.constants.ZSTD_c_enableLongDistanceMatching]: 1,
      // A match may reach back 16 MiB, which is as much as a transcript's segment is read in at once.
      [NodeZlib.constants.ZSTD_c_windowLog]: 24,
      // A frame with a changed byte then fails to open in any zstd reader, not only in ours.
      [NodeZlib.constants.ZSTD_c_checksumFlag]: 1
    }
  })

/**
 * The captured bytes of a stored segment whose hash was just checked, for a reader that has the hash and no manifest.
 *
 * **Gotchas**
 *
 * Bytes that are not whole may open as part of their text: Bun 1.4.4 returns what it decoded of a frame cut short and
 * reports no error. Give the size to {@link unpackSegment} wherever the manifest is at hand.
 *
 * @see {@link packSegment} for how the bytes were stored
 * @category converting
 */
export const unpackChecked = (stored: Uint8Array): O.Option<Uint8Array> =>
  isFrame(stored) ? O.getSuccess(Result.try(() => NodeZlib.zstdDecompressSync(stored))) : O.some(stored)

/**
 * The captured bytes of a stored segment, or none when they are not as many as its manifest says. A segment stored
 * before compression comes back as it is, also when the captured file was itself a zstd file.
 *
 * @see {@link packSegment} for how the bytes were stored
 * @see {@link unpackChecked} for a reader without the manifest
 * @category converting
 */
export const unpackSegment = (input: {
  readonly stored: Uint8Array
  readonly size: ByteSize.ByteSize
}): O.Option<Uint8Array> =>
  A.findFirst([...O.toArray(unpackChecked(input.stored)), input.stored], (bytes) =>
    ByteSize.Equivalence(ByteSize.bytes(bytes.length), input.size)
  )
