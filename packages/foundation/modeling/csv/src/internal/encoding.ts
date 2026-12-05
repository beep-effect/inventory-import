/**
 * From bytes to text. A byte-order mark names UTF-8 or UTF-16; otherwise valid UTF-8 is UTF-8 and anything else is
 * read as Windows-1252, the encoding Excel writes "CSV (Comma delimited)" in, as the app's old reader did. UTF-8 is
 * validated here, so the first invalid byte has an offset; `TextDecoder` with `fatal` would only throw.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"

import type { CsvEncodingName } from "../CsvOptions.schema.ts"
import type { CsvEncodingFromBom } from "../CsvRead.schema.ts"

/** The width advertised by a legal UTF-8 leading byte, or zero for an illegal lead. */
const sequenceWidth = (lead: number): number => {
  if (lead < 0x80) return 1
  if (lead < 0xc2) return 0
  if (lead < 0xe0) return 2
  if (lead < 0xf0) return 3
  if (lead < 0xf5) return 4
  return 0
}

/** E0 and F0 need a higher second byte to rule out overlong encodings. */
const minSecondByte = (lead: number): number => {
  if (lead === 0xe0) return 0xa0
  if (lead === 0xf0) return 0x90
  return 0x80
}

/** ED stops before the surrogate range and F4 at the last Unicode scalar value. */
const maxSecondByte = (lead: number): number => {
  if (lead === 0xed) return 0x9f
  if (lead === 0xf4) return 0x8f
  return 0xbf
}

/** The offset of the first byte that breaks UTF-8, or none when all of `bytes` is valid UTF-8.
 *
 * @category getters
 */
export const firstInvalidUtf8 = (bytes: Uint8Array): O.Option<number> => {
  // A missing byte reads as zero, which fails every continuation-byte range.
  const byteAt = (offset: number): number => bytes[offset] ?? 0
  const widthAt = (start: number): number => {
    const lead = byteAt(start)
    const width = sequenceWidth(lead)
    if (width < 2) return width
    const second = byteAt(start + 1)
    if (!Num.between(second, { minimum: minSecondByte(lead), maximum: maxSecondByte(lead) })) return 0
    for (let offset = 2; offset < width; offset += 1) {
      if ((byteAt(start + offset) & 0xc0) !== 0x80) return 0
    }
    return width
  }

  let start = 0
  while (start < bytes.length) {
    const width = widthAt(start)
    if (width === 0) return O.some(start)
    start += width
  }
  return O.none()
}

const byteOrderMarks = [
  ["utf-8", [0xef, 0xbb, 0xbf]],
  ["utf-16le", [0xff, 0xfe]],
  ["utf-16be", [0xfe, 0xff]]
] as const

/** Which byte-order mark the bytes start with.
 *
 * @category getters
 */
export const bomOf = (bytes: Uint8Array): O.Option<CsvEncodingFromBom["encoding"]> => {
  for (const [encoding, mark] of byteOrderMarks) {
    if (A.every(mark, (byte, index) => bytes[index] === byte)) return O.some(encoding)
  }
  return O.none()
}

/** Decodes bytes in an encoding; a leading byte-order mark of that encoding is dropped.
 *
 * @category converting
 */
export const decodeBytes = (input: { readonly bytes: Uint8Array; readonly encoding: CsvEncodingName }): string =>
  new TextDecoder(input.encoding).decode(input.bytes)

const encoder = new TextEncoder()

/** UTF-8 bytes of a text.
 *
 * @category converting
 */
export const encodeUtf8 = (text: string): Uint8Array => encoder.encode(text)
