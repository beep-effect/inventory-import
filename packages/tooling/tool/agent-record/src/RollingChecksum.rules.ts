/**
 * A checksum that moves over bytes one at a time, so that a whole store can be searched for a secret with a hash taken
 * only where the checksum agrees. The one thing not to break: the base and the sixteen bits that are kept. A checksum
 * printed before would then find nothing.
 *
 * @packageDocumentation
 */

/** What the checksum so far is multiplied by before the next byte is added, in 32 bits. */
const base = 0x5bd1e995

/** The 32 bits after every byte of a window. */
const stateOf = (bytes: Uint8Array): number => {
  let state = 0
  for (let at = 0; at < bytes.length; at += 1) state = (Math.imul(state, base) + (bytes[at] ?? 0)) | 0
  return state
}

/** For each value of a byte, what it still adds when the window has just moved past it. */
const leavingOf = (byteLength: number): Int32Array => {
  let power = 1
  for (let at = 0; at < byteLength; at += 1) power = Math.imul(power, base)
  return Int32Array.from({ length: 256 }, (_, byte) => Math.imul(byte, power))
}

/**
 * The checksum of these bytes, from 0 to 65,535.
 *
 * **Details**
 *
 * The high sixteen of the 32 bits are kept: the low ones depend on the low bits of the bytes alone.
 *
 * @see {@link candidateOffsets} for the search that uses it
 * @category getters
 */
export const checksumOf = (bytes: Uint8Array): number => stateOf(bytes) >>> 16

/**
 * Every offset where a window of `byteLength` bytes has this checksum, in order.
 *
 * **Gotchas**
 *
 * Other windows share it, about one in 65,536. Only a hash of the window says that it is the one looked for.
 *
 * @see {@link checksumOf} for the checksum of one window
 * @category getters
 */
export const candidateOffsets = (input: {
  readonly bytes: Uint8Array
  readonly byteLength: number
  readonly checksum: number
}): ReadonlyArray<number> => {
  const { bytes, byteLength, checksum } = input
  const found: Array<number> = []
  if (bytes.length < byteLength) return found
  const leaving = leavingOf(byteLength)
  const last = bytes.length - byteLength
  let state = stateOf(bytes.subarray(0, byteLength))
  for (let at = 0; at <= last; at += 1) {
    if (state >>> 16 === checksum) found.push(at)
    // Past the last window the next byte is missing and counts as zero. That state is never compared.
    const left = leaving[bytes[at] ?? 0] ?? 0
    state = (Math.imul(state, base) + (bytes[at + byteLength] ?? 0) - left) | 0
  }
  return found
}
