/**
 * The one append every JSONC reader accumulates through.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

/**
 * In-place accumulation shared by JSONC parsing, scanning and formatting.
 *
 * **Details**
 *
 * Kept as an internal seam so tests can count actual indexed reads and writes
 * inside an append, including copies of previously accumulated elements.
 *
 * **Example** (Accumulate without copying the prefix)
 *
 * ```ts
 * import { accumulation } from "./accumulation.ts"
 *
 * const items: Array<number> = []
 * accumulation.append(items, 1)
 * items // => [1]
 * ```
 *
 * @category constants
 */
export const accumulation: {
  append: {
    <T>(item: T): (items: Array<T>) => void
    <T>(items: Array<T>, item: T): void
  }
} = {
  append: dual(2, <T>(items: Array<T>, item: T): void => {
    items.push(item)
  })
}
