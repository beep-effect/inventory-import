/**
 * Counting the frames of a TIFF from its bytes, so a caller can treat each frame as a page without decoding an image.
 *
 * @packageDocumentation
 */

import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

const tiffLittleEndian = 0x4949
const tiffBigEndian = 0x4d4d
const tiffMagic = 42
const tiffEntryBytes = 12

/** The parts of a classic TIFF header the directory walk needs. */
interface TiffHeader {
  readonly firstDirectory: number
  readonly littleEndian: boolean
  readonly view: DataView
}

/** Where the directory walk is: the bytes, the next directory's offset, the offsets seen and the frames counted. */
interface DirectoryWalk {
  readonly header: TiffHeader
  readonly offset: number
  readonly seen: HashSet.HashSet<number>
  readonly frames: number
}

/** The header of a classic TIFF, none for bytes with another byte-order mark or magic number. */
const tiffHeader = (bytes: Uint8Array): O.Option<TiffHeader> => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const order = bytes.byteLength < 8 ? 0 : view.getUint16(0, false)
  const littleEndian = order === tiffLittleEndian
  return (littleEndian || order === tiffBigEndian) && view.getUint16(2, littleEndian) === tiffMagic
    ? O.some({ firstDirectory: view.getUint32(4, littleEndian), littleEndian, view })
    : O.none()
}

/** The offset of the next-directory pointer of the directory at `walk.offset`, past the end when it has none. */
const nextPointerOffset = (walk: DirectoryWalk): number =>
  walk.offset + 2 > walk.header.view.byteLength
    ? walk.header.view.byteLength
    : walk.offset + 2 + walk.header.view.getUint16(walk.offset, walk.header.littleEndian) * tiffEntryBytes

/** The number of directories in the chain from `walk.offset`, none when the chain runs off the end or loops. */
const chainLength = (walk: DirectoryWalk): O.Option<number> => {
  const next = nextPointerOffset(walk)
  return walk.offset === 0
    ? O.some(walk.frames)
    : next + 4 > walk.header.view.byteLength || HashSet.has(walk.seen, walk.offset)
      ? O.none()
      : chainLength({
          header: walk.header,
          offset: walk.header.view.getUint32(next, walk.header.littleEndian),
          seen: HashSet.add(walk.seen, walk.offset),
          frames: walk.frames + 1
        })
}

/**
 * Count the frames (image file directories) of a TIFF from its bytes, without decoding any image.
 *
 * **Details**
 *
 * Walks the directory chain from the header: each directory holds a two-byte entry count, that many twelve-byte
 * entries, and the offset of the next directory, zero at the end. Bytes that are not a classic TIFF (wrong byte-order
 * mark or magic number) or whose chain runs off the end or loops yield none, so a caller treats them as a file it
 * cannot describe, not as one frame.
 *
 * **Example** (Count a one-frame TIFF)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { tiffFrameCount } from "@beep/poppler/PopplerTiff"
 *
 * // Little-endian header, one directory at offset 8 with zero entries and no successor.
 * const bytes = new Uint8Array([0x49, 0x49, 42, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0])
 * O.contains(tiffFrameCount(bytes), 1) // => true
 * O.isNone(tiffFrameCount(new Uint8Array([1, 2, 3]))) // => true
 * ```
 *
 * @category getters
 */
export const tiffFrameCount = (bytes: Uint8Array): O.Option<number> =>
  tiffHeader(bytes).pipe(
    O.flatMap((header) => chainLength({ header, offset: header.firstDirectory, seen: HashSet.empty(), frames: 0 })),
    O.filter((frames) => frames > 0)
  )
