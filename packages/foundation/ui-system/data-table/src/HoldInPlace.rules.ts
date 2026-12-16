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

import { checkWords, heldWords } from "./EditWords.data.ts"
import { HeldMove } from "./values/HeldMove.value.ts"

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
 * The lines with the held row at its place: taken out from wherever the query put it (or nowhere, when the query no
 * longer has it) and put back at the place it had, or last when the lines are now fewer. Every other line keeps the
 * query's order.
 *
 * @category getters
 */
export const holdInPlace = <A>(input: {
  readonly items: ReadonlyArray<A>
  readonly held: Held<A>
  readonly keyOf: (item: A) => O.Option<string>
}): ReadonlyArray<A> => {
  const others = A.filter(input.items, (item) => !O.exists(input.keyOf(item), (key) => key === input.held.key))
  // Held at its index, kept within the list (`insertAt` takes every index from none to the length).
  const at = Num.clamp(input.held.index, { minimum: 0, maximum: others.length })
  return A.appendAll(A.append(A.take(others, at), input.held.item), A.drop(others, at))
}

/**
 * What the held row will do when focus leaves it: go, when the table no longer holds it at all; leave, when the query
 * no longer has it; move into the group the query
 * now puts it in, when that is not the group it is held in; move, when the query puts it at another place; nothing
 * otherwise.
 *
 * @category getters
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
    Removed: () => checkWords.gone,
    Leaves: () => heldWords.leaves,
    Regroups: ({ group }) => `${heldWords.regroups.before} ${group}: ${heldWords.regroups.after}`,
    Reorders: () => heldWords.reorders
  })
