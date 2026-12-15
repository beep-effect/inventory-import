/**
 * Exact-canary counting for scrub tests: how many times the fixtures' runtime canaries occur in a text, without
 * exposing a match.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Str from "effect/String"

/**
 * Count exact runtime canaries in a text without exposing a match.
 *
 * **Example** (Count canaries in a text)
 *
 * ```ts
 * import { countCanaries } from "./CanaryScan.ts"
 *
 * countCanaries("a-x-a", [() => "a"]) // => 2
 * ```
 *
 * @category getters
 */
export const countCanaries: {
  /**
   * Data-first: count every builder's canary in `text`.
   *
   * **Example** (Data-first count)
   *
   * ```ts
   * import { countCanaries } from "./CanaryScan.ts"
   *
   * countCanaries("[REDACTED]", [() => "secret"]) // => 0
   * ```
   *
   * @category getters
   */
  (text: string, builders: ReadonlyArray<() => string>): number
  /**
   * Data-last: a counter over texts for one set of builders.
   *
   * **Example** (Data-last count)
   *
   * ```ts
   * import { countCanaries } from "./CanaryScan.ts"
   *
   * countCanaries([() => "b"])("b b") // => 2
   * ```
   *
   * @category getters
   */
  (builders: ReadonlyArray<() => string>): (text: string) => number
} = dual(2, (text: string, builders: ReadonlyArray<() => string>): number =>
  A.reduce(builders, 0, (count, build) => count + A.length(Str.split(text, build())) - 1)
)
