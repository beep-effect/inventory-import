/**
 * The head-index worklist the downward walk iterates, and its parent real-path lookup.
 *
 * **Details**
 *
 * The descent is a worklist, not a recursion, so it cannot overflow the stack; it is dequeued by head index, never
 * `Array.shift()`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"

/**
 * Iterate a growing worklist by head index, stopping at a missing frame.
 *
 * **Details**
 *
 * Frames pushed onto the list while it is iterated are visited too, in the order they were pushed.
 *
 * **Example** (Visit queued frames)
 *
 * ```ts
 * import { walkFrames } from "./worklist.ts"
 *
 * Array.from(walkFrames(["root", "child"])) // => ["root", "child"]
 * ```
 *
 * @category combinators
 */
export function* walkFrames<T>(frames: ReadonlyArray<T | undefined>): Generator<T> {
  for (let head = 0; head < frames.length; head += 1) {
    const frame = frames[head]
    if (P.isUndefined(frame)) return
    yield frame
  }
}

/**
 * A frame's parent real path: the last ancestor on its branch, or the frame's own absolute path when the chain is
 * empty.
 *
 * **Example** (Resolve an empty ancestor chain)
 *
 * ```ts
 * import { parentRealPath } from "./worklist.ts"
 *
 * parentRealPath([], "/repo") // => "/repo"
 * parentRealPath(["/repo", "/repo/src"], "/link") // => "/repo/src"
 * ```
 *
 * @category getters
 */
export const parentRealPath: {
  /**
   * Data-last: the frame's absolute path first, the ancestors after.
   *
   * **Example** (Resolve an empty chain in a pipe)
   *
   * ```ts
   * import { parentRealPath } from "./worklist.ts"
   *
   * parentRealPath("/repo")([]) // => "/repo"
   * ```
   */
  (absolute: string): (ancestors: ReadonlyArray<string>) => string
  /**
   * Data-first: the ancestors, then the frame's absolute path.
   *
   * **Example** (Resolve the last ancestor)
   *
   * ```ts
   * import { parentRealPath } from "./worklist.ts"
   *
   * parentRealPath(["/repo", "/repo/src"], "/link") // => "/repo/src"
   * ```
   */
  (ancestors: ReadonlyArray<string>, absolute: string): string
} = dual(2, (ancestors: ReadonlyArray<string>, absolute: string): string =>
  A.lastNonEmpty(A.prepend(ancestors, absolute))
)
