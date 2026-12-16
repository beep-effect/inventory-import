/**
 * The one append every JSONC reader accumulates through.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"

/**
 * An in-place append onto a list one reader fills, data-first or data-last.
 *
 * @category models
 */
export interface Append {
  <T>(item: T): (items: Array<T>) => void
  <T>(items: Array<T>, item: T): void
}

const pushInPlace: Append = dual(2, <T>(items: Array<T>, item: T): void => {
  items.push(item)
})

const implementation: MutableRef.MutableRef<Append> = MutableRef.make(pushInPlace)

/**
 * In-place accumulation shared by JSONC parsing, scanning and formatting.
 *
 * **Details**
 *
 * Kept as an internal seam so tests can count actual indexed reads and writes
 * inside an append, including copies of previously accumulated elements:
 * `append` calls whatever `implementation` holds, and a test swaps it there.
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
  readonly append: Append
  readonly implementation: MutableRef.MutableRef<Append>
} = {
  append: dual(2, <T>(items: Array<T>, item: T): void => MutableRef.get(implementation)(items, item)),
  implementation
}
