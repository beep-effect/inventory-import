/**
 * How a segment's bytes are stored: one zstd frame a segment, made after redaction and named by its own hash, so each
 * file opens by itself with any zstd reader. A segment captured before compression is stored as the bytes themselves.
 * The one thing not to break: both open through {@link unpackSegment}, because nothing in the store is ever rewritten.
 *
 * @packageDocumentation
 */

import * as NodeZlib from "node:zlib"

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"

/** The four bytes a zstd frame begins with (RFC 8878). They are not valid UTF-8, so no captured text begins so. */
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
      // The reader's own window, 16 MiB, so a match may reach back to the segment's first byte.
      [NodeZlib.constants.ZSTD_c_windowLog]: 24
    }
  })

/**
 * The captured bytes of a stored segment, or none when its frame is damaged. A segment stored before compression
 * comes back as it is.
 *
 * @see {@link packSegment} for how the bytes were stored
 * @category converting
 */
export const unpackSegment = (stored: Uint8Array): O.Option<Uint8Array> =>
  isFrame(stored) ? O.getSuccess(Result.try(() => NodeZlib.zstdDecompressSync(stored))) : O.some(stored)
