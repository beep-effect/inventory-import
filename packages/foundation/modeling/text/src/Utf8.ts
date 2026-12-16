/**
 * Byte measurements for text encoded as UTF-8.
 * @packageDocumentation
 */

import * as ByteSize from "effect/ByteSize"

const encoder = new TextEncoder()

/**
 * Counts the bytes a string occupies in UTF-8.
 *
 * **Details**
 *
 * Each unpaired UTF-16 surrogate encodes as the three-byte replacement character U+FFFD.
 *
 * **Example** (Measure a byte offset)
 *
 * ```ts
 * import * as Utf8 from "@beep/text/Utf8"
 *
 * Utf8.byteLength("😀") // => 4
 * ```
 *
 * @category getters
 */
export const byteLength = (text: string): number => encoder.encode(text).byteLength

/**
 * Measures a string in UTF-8 bytes for use in a byte budget.
 *
 * **Example** (Measure text for a byte budget)
 *
 * ```ts
 * import * as Utf8 from "@beep/text/Utf8"
 * import * as ByteSize from "effect/ByteSize"
 *
 * ByteSize.toNumberUnsafe(Utf8.size("é")) // => 2
 * ```
 *
 * @category getters
 */
export const size = (text: string): ByteSize.ByteSize => ByteSize.bytes(byteLength(text))
