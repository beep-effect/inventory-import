/**
 * How a long list is cut into the pieces it travels and is stored in, each one JSON array. The one thing not to
 * break: a piece is measured on the text it is written as, its brackets and commas with it, never by the number of
 * its values.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import * as Utf8 from "@beep/text/Utf8"

/**
 * How long a text is, both ways a store may count it: a "€" is one character and three bytes.
 *
 * @category models
 */
export interface TextSize {
  readonly chars: number
  readonly bytes: number
}

/**
 * Measures a text once in characters and in bytes of UTF-8.
 *
 * **Example** (A character of three bytes)
 *
 * ```ts
 * import { textSize } from "@inventory/catalog-domain/Staging/Pieces.rules"
 *
 * textSize("5 €") // => { chars: 3, bytes: 5 }
 * ```
 *
 * @category getters
 */
export const textSize = (text: string): TextSize => ({ chars: text.length, bytes: Utf8.byteLength(text) })

/**
 * The pieces a list travels in, each one value or more.
 *
 * @category models
 */
export type Pieces<Value> = ReadonlyArray<A.NonEmptyReadonlyArray<Value>>

/**
 * The size of the JSON array that holds one value alone: the value's own text and the two brackets around it.
 *
 * **Example** (One number in its array)
 *
 * ```ts
 * import { sizeAlone, textSize } from "@inventory/catalog-domain/Staging/Pieces.rules"
 *
 * sizeAlone(textSize("333")) // => { chars: 5, bytes: 5 }
 * ```
 *
 * @category getters
 */
export const sizeAlone = ({ chars, bytes }: TextSize): TextSize => ({ chars: chars + 2, bytes: bytes + 2 })

// An array with one more value in it: the value's text, and the comma before it.
const sizeWith = ({ piece, next }: { readonly piece: TextSize; readonly next: TextSize }): TextSize => ({
  chars: piece.chars + 1 + next.chars,
  bytes: piece.bytes + 1 + next.bytes
})

/**
 * Cuts a list into pieces in order, each as full as it may be: a piece ends before the value that would make it hold
 * more than `most` values, or make its JSON array a size `fits` refuses.
 *
 * **Details**
 *
 * `sizes` holds the size of each value's JSON, at the value's own place. A value whose array does not fit alone still
 * goes alone: whether that is a refusal is the caller's to say (`sizeAlone`).
 *
 * **Example** (Cutting by size before the count is reached)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { cutPieces, textSize } from "@inventory/catalog-domain/Staging/Pieces.rules"
 *
 * const sizes = A.map(["1", "22", "333", "4"], textSize)
 * cutPieces({ values: [1, 22, 333, 4], sizes, most: 3, fits: ({ chars }) => chars <= 6 })
 * // => [[1, 22], [333], [4]]
 * ```
 *
 * @category converting
 */
export const cutPieces = <Value>(input: {
  readonly values: ReadonlyArray<Value>
  readonly sizes: ReadonlyArray<TextSize>
  readonly most: number
  readonly fits: (size: TextSize) => boolean
}): Pieces<Value> => {
  const { values, sizes, most, fits } = input
  return A.unfold(0, (start) => {
    if (start >= sizes.length) return O.none()
    let size = sizeAlone(A.getUnsafe(sizes, start))
    let end = start + 1
    while (end < sizes.length && end - start < most) {
      size = sizeWith({ piece: size, next: A.getUnsafe(sizes, end) })
      if (!fits(size)) break
      end += 1
    }
    return O.some([A.makeBy(end - start, (index) => A.getUnsafe(values, start + index)), end])
  })
}
