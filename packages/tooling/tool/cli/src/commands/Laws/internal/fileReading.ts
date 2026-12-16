/**
 * The budget of the file a walking law is reading, held for one file at a time: a law that reads a file from start to
 * end without a pause sets it when it starts, and each step of its walk spends from it through the node it is at.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

import type { Budget } from "./budget.ts"
import { budgetOf } from "./budget.ts"
import type { Node } from "./tryCode.ts"
import { child } from "./tryCode.ts"

/**
 * The reading of one file by a walking law: its budget, and the steps that spend from it at a node.
 *
 * @category models
 */
export interface FileReading {
  /** The budget of the file being read, which the law sets when it starts a file. */
  readonly reading: MutableRef.MutableRef<Budget>
  /** `read()` as one read inside another of the file being read, at `node`. */
  readonly within: {
    /**
     * Data-last: the fallback and the read first, for a pipe over the node.
     *
     * **Example** (Reading at a node in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import type { FileReading } from "./fileReading.ts"
     * import { fileReading } from "./fileReading.ts"
     *
     * const reading: FileReading = fileReading(10)
     * const node = { type: "Identifier", name: "x", start: 0, end: 1 }
     * pipe(node, reading.within("none", () => "read"))
     * // => "read"
     * ```
     */
    <A>(fallback: A, read: () => A): (node: Node) => A
    /**
     * Data-first: the node, the fallback and the read.
     *
     * **Example** (Reading at a node)
     *
     * ```ts
     * import type { FileReading } from "./fileReading.ts"
     * import { fileReading } from "./fileReading.ts"
     *
     * const reading: FileReading = fileReading(10)
     * const node = { type: "Identifier", name: "x", start: 0, end: 1 }
     * reading.within(node, "none", () => "read")
     * // => "read"
     * ```
     */
    <A>(node: Node, fallback: A, read: () => A): A
  }
  /** `judge()` as one judgement of the file being read that follows a name, at `node`. */
  readonly following: {
    /**
     * Data-last: the fallback and the judgement first, for a pipe over the node.
     *
     * **Example** (Judging at a node in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import type { FileReading } from "./fileReading.ts"
     * import { fileReading } from "./fileReading.ts"
     *
     * const reading: FileReading = fileReading(10)
     * const node = { type: "Identifier", name: "x", start: 0, end: 1 }
     * pipe(node, reading.following("none", () => "judged"))
     * // => "judged"
     * ```
     */
    <A>(fallback: A, judge: () => A): (node: Node) => A
    /**
     * Data-first: the node, the fallback and the judgement.
     *
     * **Example** (Judging at a node)
     *
     * ```ts
     * import type { FileReading } from "./fileReading.ts"
     * import { fileReading } from "./fileReading.ts"
     *
     * const reading: FileReading = fileReading(10)
     * const node = { type: "Identifier", name: "x", start: 0, end: 1 }
     * reading.following(node, "none", () => "judged")
     * // => "judged"
     * ```
     */
    <A>(node: Node, fallback: A, judge: () => A): A
  }
  /** Counts `count` steps of the file being read, one when it says none. */
  readonly tick: (options: { readonly count?: number; readonly at?: number }) => boolean
  /** The value under the wrappers `wrappers` names, each holding it under `expression`: a step each. */
  readonly unwrapped: (wrappers: ReadonlyArray<string>) => (node: Node) => Node
}

/**
 * A reading of one file at a time for a walking law that may take `perCharacter` steps on each character.
 *
 * **Example** (Taking off the brackets around a name)
 *
 * ```ts
 * import { fileReading } from "./fileReading.ts"
 *
 * const { unwrapped } = fileReading(10)
 * const name = { type: "Identifier", name: "x", start: 1, end: 2 }
 * unwrapped(["ParenthesizedExpression"])({ type: "ParenthesizedExpression", expression: name, start: 0, end: 3 }).type
 * // => "Identifier"
 * ```
 *
 * @category constructors
 */
export const fileReading = (perCharacter: number): FileReading => {
  const reading = MutableRef.make(budgetOf({ length: 0, perCharacter }))
  const tick = (options: { readonly count?: number; readonly at?: number }): boolean => reading.current.tick(options)
  return {
    reading,
    within: dual(3, <A>(node: Node, fallback: A, read: () => A): A =>
      reading.current.within(node.start, fallback, read)
    ),
    following: dual(3, <A>(node: Node, fallback: A, judge: () => A): A =>
      reading.current.following(node.start, fallback, judge)
    ),
    tick,
    unwrapped:
      (wrappers: ReadonlyArray<string>) =>
      (node: Node): Node => {
        let inner = node
        while (A.contains(wrappers, inner.type) && tick({})) {
          const next = child(inner, "expression")
          if (O.isNone(next)) return inner
          inner = next.value
        }
        return inner
      }
  }
}
