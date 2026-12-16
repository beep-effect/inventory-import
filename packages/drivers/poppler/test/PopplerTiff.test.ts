/**
 * Counting TIFF frames from the directory chain: both byte orders, several frames, an empty or looping chain, a chain
 * that runs off the end, and bytes that are no TIFF.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"

import { tiffFrameCount } from "@beep/poppler/PopplerTiff"

/** How a synthetic TIFF is laid out: its byte order, how many empty directories it chains, and whether the last loops. */
interface TiffLayout {
  readonly littleEndian: boolean
  readonly directories: number
  readonly loop: boolean
}

/** A classic TIFF whose directories hold no entries, chained one after another from offset 8. */
const tiffBytes = (layout: TiffLayout): Uint8Array => {
  const bytes = new Uint8Array(8 + layout.directories * 6)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, layout.littleEndian ? 0x4949 : 0x4d4d, false)
  view.setUint16(2, 42, layout.littleEndian)
  view.setUint32(4, layout.directories === 0 ? 0 : 8, layout.littleEndian)
  A.forEach(layout.directories === 0 ? [] : A.range(0, layout.directories - 1), (index) => {
    const offset = 8 + index * 6
    const last = index === layout.directories - 1
    view.setUint16(offset, 0, layout.littleEndian)
    view.setUint32(offset + 2, last ? (layout.loop ? 8 : 0) : offset + 6, layout.littleEndian)
  })
  return bytes
}

describe("tiffFrameCount", () => {
  it("counts TIFF frames from the directory chain without decoding", () => {
    assertSome(tiffFrameCount(tiffBytes({ littleEndian: true, directories: 1, loop: false })), 1)
    assertSome(tiffFrameCount(tiffBytes({ littleEndian: false, directories: 1, loop: false })), 1)
    assertSome(tiffFrameCount(tiffBytes({ littleEndian: true, directories: 3, loop: false })), 3)
    assertNone(tiffFrameCount(tiffBytes({ littleEndian: true, directories: 0, loop: false })))
    assertNone(tiffFrameCount(tiffBytes({ littleEndian: true, directories: 2, loop: true })))
    assertNone(tiffFrameCount(new Uint8Array([0x49, 0x49, 42, 0, 200, 0, 0, 0])))
    assertNone(tiffFrameCount(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])))
    assertNone(tiffFrameCount(new Uint8Array([1, 2, 3])))
  })
})
