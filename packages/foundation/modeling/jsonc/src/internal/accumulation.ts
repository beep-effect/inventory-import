/**
 * The one append every JSONC reader accumulates through.
 *
 * @packageDocumentation
 */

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
export const accumulation = {
  append<T>(items: Array<T>, item: T): void {
    items.push(item)
  }
}
