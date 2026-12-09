/**
 * What the law for defects (`OrDie.check.ts`) reads in one file, from its syntax tree: each `Effect.orDie` and
 * `Effect.orDieWith`, called or handed on (`Effect.orDie(effect)`, `.pipe(Effect.orDie)`). Each turns every failure of
 * an effect into a defect without saying which, so a storage or outside failure a person meets becomes a bare 500
 * (decision "a defect is named at its place", 2026-12-01). The tree is read, not the text, so the words in a comment
 * or a string are no place.
 *
 * **Details**
 *
 * What it does not see, each passed as no place:
 *
 * - `Effect` under another name, or a member taken out of it (`const { orDie } = Effect`): `imports:check` refuses
 *   both, so the place is refused there.
 * - The same on another module (`Layer.orDie`, `Stream.orDie`): none is written today; the law reads `Effect`'s.
 * - A computed member (`Effect["orDie"]`).
 *
 * The file is read the way the `try` law reads one (`tryCode.ts`): refused at the place being read when the scan before
 * parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"

import type { Unread } from "./budget.ts"
import { bare } from "./idiomsCode.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { identifierName, lawReadOf } from "./tryCode.ts"

/**
 * What reading one file gives: the lines of its places, or where and why the law stopped.
 *
 * @category models
 */
export interface OrDieRead {
  /** The lines, from 1, of each place, in order; none when the law stopped. */
  readonly found: ReadonlyArray<number>
  /** Where the law stopped reading and why (`budget.ts`): then nothing else of the file is said. */
  readonly unread: O.Option<{ readonly line: number; readonly unread: Unread }>
}

/**
 * The members of `Effect` that make every failure a defect.
 *
 * @category constants
 */
export const orDieMembers: ReadonlyArray<string> = ["orDie", "orDieWith"]

/** Whether a node is `Effect.orDie` or `Effect.orDieWith`. */
const isOrDie = (node: Node): boolean =>
  node.type === "MemberExpression" &&
  node["computed"] !== true &&
  O.exists(identifierName(bare(node["object"])), (name) => name === "Effect") &&
  O.exists(identifierName(node["property"]), (name) => A.contains(orDieMembers, name))

const byLine: Order.Order<number> = Order.Number

/**
 * Every `Effect.orDie` and `Effect.orDieWith` in `source`, or where and why it was not read.
 *
 * **Example** (Locating a failure converted into a defect)
 *
 * ```ts
 * import { readOrDie } from "./orDieCode.ts"
 *
 * readOrDie({ file: "src/a.ts", source: "export const a = b.pipe(Effect.orDie)" }).found // => [1]
 * ```
 *
 * @category converting
 */
export const readOrDie = (input: { readonly file: string; readonly source: string }): OrDieRead => {
  const { file, source } = input
  return lawReadOf({
    file,
    source,
    stopped: (at): OrDieRead => ({
      found: [],
      unread: O.some(at)
    }),
    read: ({ program, lineAt }): OrDieRead => {
      const found = A.filterMap(nodesOf(program), (node) =>
        isOrDie(node) ? Result.succeed(lineAt(node.start)) : Result.failVoid
      )
      return { found: A.sort(found, byLine), unread: O.none() }
    }
  })
}
