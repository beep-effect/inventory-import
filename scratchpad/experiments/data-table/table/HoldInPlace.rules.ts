/**
 * An edited row held in its place while focus is in it (decision an-edited-row-holds-its-place-while-focus-is-in-it):
 * the lines the table draws with the held row put back where it was, and what the quiet line under it says it will do
 * when focus leaves the row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { heldWords, refusedWords } from "../primitives/EditWords.data.ts"

/**
 * The row held in place: its key, the place it had among the lines when its editor opened, and the line to draw for it.
 *
 * @category models
 */
export interface Held<A> {
  readonly key: string
  readonly index: number
  readonly item: A
}

/**
 * What the held row does when focus leaves it: goes, the table no longer holding it; leaves the table's query; moves
 * into another group (named); or moves in the order.
 *
 * @category models
 */
export const HeldMove = S.TaggedUnion({
  Removed: {},
  Leaves: {},
  Regroups: {
    group: S.String.pipe(S.annotateKey({ description: "The group it moves into, as its heading names it." }))
  },
  Reorders: {}
}).pipe($I.annotate("HeldMove", { description: "What an edited row held in place does when focus leaves it." }))

/**
 * Runtime type of {@link HeldMove}.
 *
 * @category models
 */
export type HeldMove = typeof HeldMove.Type

/**
 * Companion namespace for {@link HeldMove}.
 *
 * @category type-level
 */
export declare namespace HeldMove {
  /**
   * Encoded form of {@link HeldMove}.
   *
   * @category type-level
   */
  export type Encoded =
    | { readonly _tag: "Removed" }
    | { readonly _tag: "Leaves" }
    | { readonly _tag: "Regroups"; readonly group: string }
    | {
        readonly _tag: "Reorders"
      }
}

/**
 * The lines with the held row at its place: taken out from wherever the query put it (or nowhere, when the query no
 * longer has it) and put back at the place it had, or last when the lines are now fewer. Every other line keeps the
 * query's order.
 *
 * @category rules
 */
export const holdInPlace = <A>(input: {
  readonly items: ReadonlyArray<A>
  readonly held: Held<A>
  readonly keyOf: (item: A) => O.Option<string>
}): ReadonlyArray<A> => {
  const others = A.filter(input.items, (item) => !O.exists(input.keyOf(item), (key) => key === input.held.key))
  const atPlace = A.insertAt(
    others,
    Num.clamp(input.held.index, { minimum: 0, maximum: others.length }),
    input.held.item
  )
  return O.isSome(atPlace) ? atPlace.value : A.append(others, input.held.item)
}

/**
 * What the held row will do when focus leaves it: go, when the table no longer holds it at all; leave, when the query
 * no longer has it; move into the group the query
 * now puts it in, when that is not the group it is held in; move, when the query puts it at another place; nothing
 * otherwise.
 *
 * @category rules
 */
export const heldMove = (input: {
  /** Whether the table still holds the row, under any query. */
  readonly inTable: boolean
  /** Whether the table's query still has the row. */
  readonly inQuery: boolean
  /** The group the row is held in, by its line key; none when the table is not grouped. */
  readonly groupThen: O.Option<string>
  /** The group the query puts the row in now: its line key and its heading's words. */
  readonly groupNow: O.Option<{ readonly line: string; readonly words: string }>
  /** The place the row is held at, and the place the query puts it now. */
  readonly indexThen: number
  readonly indexNow: O.Option<number>
}): O.Option<HeldMove> =>
  !input.inTable
    ? O.some(HeldMove.cases.Removed.make({}))
    : !input.inQuery
      ? O.some(HeldMove.cases.Leaves.make({}))
      : input.groupNow.pipe(
          O.filter((now) => !O.exists(input.groupThen, (then) => then === now.line)),
          O.match({
            onSome: (now) => O.some(HeldMove.cases.Regroups.make({ group: now.words })),
            onNone: () =>
              O.exists(input.indexNow, (now) => now !== input.indexThen)
                ? O.some(HeldMove.cases.Reorders.make({}))
                : O.none()
          })
        )

/**
 * The quiet line under the held row: "No longer in this filter: it goes when you move on.", "Now in components: it
 * moves when you move on.", or that its place in the order changes.
 *
 * @category formatting
 */
export const heldMoveSentence = (move: HeldMove): string =>
  HeldMove.match(move, {
    Removed: () => refusedWords.gone,
    Leaves: () => heldWords.leaves,
    Regroups: ({ group }) => `${heldWords.regroups.before} ${group}: ${heldWords.regroups.after}`,
    Reorders: () => heldWords.reorders
  })
