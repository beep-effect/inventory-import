/**
 * Where lines end in the bytes of a file.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

const newline = 0x0a

/**
 * The index of the last newline, if the bytes hold one.
 *
 * @category getters
 */
export const lastNewline = (bytes: Uint8Array): O.Option<number> => {
  // A typed array, which effect/Array does not take: the last newline is found by walking back from the end.
  let at = bytes.length - 1
  while (at >= 0 && bytes[at] !== newline) at -= 1
  return at >= 0 ? O.some(at) : O.none()
}
