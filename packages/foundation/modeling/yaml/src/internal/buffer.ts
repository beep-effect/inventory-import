/**
 * A growable list kept behind functions, for composer state that a document's composition fills in place. Whoever
 * holds a buffer reads its items only through `items`, which never hands out a list it can change.
 *
 * **Details**
 *
 * The composer records diagnostics and escaped comments while it walks a document. A record field may not hold a
 * changeable list, so each one sits in a buffer and changes only through its functions. Each change is the native
 * array operation it names, so the composer's output is the same as before; clearing is a `replace` with `[]`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

/**
 * A list that changes only through its own functions.
 *
 * **When to use**
 *
 * Use for composer state that a walk adds to or takes from in place, where building a new array at each
 * step would make a long document quadratic.
 *
 * **Details**
 *
 * `items` returns the current list, typed read-only: later changes show through it until `replace` swaps the list.
 *
 * **Example** (Fill a buffer and read it)
 *
 * ```ts
 * import { makeBuffer } from "./buffer.ts"
 *
 * const ranges = makeBuffer<string>([])
 * ranges.push("a-z")
 * ranges.push("0-9")
 * ranges.items() // => ["a-z", "0-9"]
 * ```
 *
 * @category models
 */
export interface Buffer<T> {
  /** The current items, read-only. */
  readonly items: () => ReadonlyArray<T>
  /** Adds an item at the end. */
  readonly push: (item: T) => void
  /** Takes the last item off, or gives `undefined` when the buffer is empty. */
  readonly pop: () => T | undefined
  /** Swaps the list for a copy of the given items. */
  readonly replace: (items: ReadonlyArray<T>) => void
}

/**
 * Makes a buffer holding a copy of the given items.
 *
 * **When to use**
 *
 * Use to start a list that composer state fills in place.
 *
 * **Details**
 *
 * The items given are copied, so the caller's own list never changes with the buffer. Start an empty one from `[]`.
 *
 * **Example** (Take the last item back off)
 *
 * ```ts
 * import { makeBuffer } from "./buffer.ts"
 *
 * const open = makeBuffer([1, 2])
 * open.pop() // => 2
 * open.items() // => [1]
 * ```
 *
 * @category constructors
 */
export const makeBuffer = <T>(initial: ReadonlyArray<T>): Buffer<T> => {
  let list: Array<T> = A.copy(initial)
  return {
    items: () => list,
    push: (item) => {
      list.push(item)
    },
    pop: () => list.pop(),
    replace: (items) => {
      list = A.copy(items)
    }
  }
}
