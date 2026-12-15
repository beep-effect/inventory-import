/**
 * Pure helpers the streaming modules share: a line with its ends trimmed, a text's size in UTF-8 bytes and a random
 * sample kept in its original order. None of them reads a file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { identity } from "effect/Function"
import * as Order from "effect/Order"
import * as Random from "effect/Random"
import * as Str from "effect/String"

/**
 * A text with the whitespace at both ends taken off, the same characters `String.prototype.trim` takes: a regular
 * expression's `\s` is that set.
 *
 * @category combinators
 */
export const trimEnds: (self: string) => string = Str.replace(/^\s+|\s+$/g, "")

/**
 * Every run of whitespace in a text written as one space.
 *
 * @category combinators
 */
export const collapseWhitespace: (self: string) => string = Str.replace(/\s+/g, " ")

/**
 * The size of a text in UTF-8 bytes.
 *
 * @category getters
 */
export const utf8ByteLength = (value: string): number => new TextEncoder().encode(value).length

/**
 * Up to `size` of the items, chosen at random with the Effect `Random` service and kept in their original order;
 * every item, in order, when there are no more than `size`.
 *
 * @category programs
 */
export const sampleInOrder = <Item>(input: {
  readonly items: ReadonlyArray<Item>
  readonly size: number
}): Effect.Effect<ReadonlyArray<Item>> => {
  const count = A.length(input.items)
  if (count <= input.size) {
    return Effect.succeed(input.items)
  }
  const indices = A.makeBy(count, identity)
  return Random.shuffle(indices).pipe(
    Effect.map((shuffled) => {
      const chosen = A.take(shuffled, input.size)
      const ordered = A.sort(chosen, Order.Number)
      return A.filterMap(
        ordered,
        Filter.fromPredicateOption((index: number) => A.get(input.items, index))
      )
    })
  )
}
