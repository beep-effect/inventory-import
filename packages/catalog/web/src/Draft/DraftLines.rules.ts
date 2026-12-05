/**
 * The lines of a draft: the one rule (`lined`) that draws every row's line after anything happens.
 * Its package's own: `update` runs it after every event.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { eachDecision, flying, sameDecision } from "./Draft.rules.ts"
import { overBound } from "./DraftHolds.data.ts"
import type { Book } from "./DraftHolds.rules.ts"
import {
  editing,
  holdsNothing,
  isHeld,
  knownOf,
  knows,
  ownSide,
  putLine,
  putUnsent,
  sidesOf,
  standsOver
} from "./DraftHolds.rules.ts"
import { Line } from "./values/Line.value.ts"
import { Side } from "./values/Side.value.ts"
import { State } from "./values/State.value.ts"

// -- The lines -------------------------------------------------------------------------------------------------------

/**
 * A side with one more of the same decision: what the server may hold of it from either. This tab's own keeps its
 * revisions; between closed tabs the later making stands (an accept made on a column matched since is not taken for one
 * made before; of two made on the same revision, the one taken up last), and so does whether the server refused it: a
 * decision made again in a tab and not refused there is no refused decision any more, and one refused there is.
 */
const together: {
  (other: Side): (one: Side) => Side
  (one: Side, other: Side): Side
} = dual(2, (one: Side, other: Side): Side => {
  const later = one.here || (!other.here && one.madeOn > other.madeOn) ? one : other
  return Side.make({
    ...one,
    madeOn: later.madeOn,
    dates: later.dates,
    seen: eachDecision([...one.seen, ...other.seen]),
    overtaken: one.overtaken && other.overtaken,
    refused: later.refused
  })
})

/**
 * Sides with more of them: two closed tabs' same decision as one. A closed tab's beside this tab's same one stays, so
 * that it is still there when this tab decides the row again; it is read once (`lineSentence`), and goes with this tab's.
 *
 * @category combinators
 */
export const withSides: {
  /**
   * Data-first. Merging equivalent decisions from the same tab.
   *
   * **Example** (Merging equivalent decisions from the same tab)
   *
   * ```ts
   * import { withSides } from "@inventory/catalog-web/Draft/DraftLines.rules"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * withSides([side], [side]).length // => 1
   * ```
   */
  (sides: ReadonlyArray<Side>, more: ReadonlyArray<Side>): ReadonlyArray<Side>
  /**
   * Data-last. Keeping decisions from two tabs distinguishable.
   *
   * **Example** (Keeping decisions from two tabs distinguishable)
   *
   * ```ts
   * import { withSides } from "@inventory/catalog-web/Draft/DraftLines.rules"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * withSides([Side.make({ ...side, here: false })])([side]).length // => 2
   * ```
   */
  (more: ReadonlyArray<Side>): (sides: ReadonlyArray<Side>) => ReadonlyArray<Side>
} = dual(2, (sides: ReadonlyArray<Side>, more: ReadonlyArray<Side>): ReadonlyArray<Side> =>
  A.reduce(more, sides, (line, one) => {
    const merges = (side: Side): boolean => side.here === one.here && sameDecision(side.decision, one.decision)
    return A.some(line, merges) ? A.map(line, (side) => (merges(side) ? together(side, one) : side)) : [...line, one]
  })
)

/** One row as everything known now has it: what waits, and its line. */
const linedRow: {
  (draft: State, book: Book, rowId: string): void
  (book: Book, rowId: string): (draft: State) => void
} = dual(3, (draft: State, book: Book, rowId: string): void => {
  const theirs = knownOf(draft, rowId)
  const out = R.has(flying(draft), rowId)
  const waits = R.get(book.unsent, rowId)
  // A row that waits and that the server holds already is never sent again.
  if (O.exists(waits, (side) => !side.live && !out && isHeld(draft, rowId, side))) {
    delete book.unsent[rowId]
    // This tab's own, beside a closed tab's other decision that asks: what the server holds is this tab's, and is its
    // side of the line, never said as somebody else's. Whatever it was sent as may be on the server still (the picture
    // that says it is held may be older than the save): the next decision of the row stands over it too.
    O.map(
      O.filter(waits, (side) => side.here),
      (side) => {
        book.sentBefore[rowId] = A.takeRight(
          eachDecision([
            ...O.match(R.get(book.sentBefore, rowId), { onNone: A.empty, onSome: identity }),
            ...side.seen
          ]),
          overBound
        )
        const others = sidesOf(book, rowId)
        if (A.some(others, (one) => !one.here && Side.isGood(one) && !sameDecision(one.decision, side.decision))) {
          putLine(book, rowId, withSides([Side.make({ ...side, seen: [side.decision], overtaken: false })], others))
        }
      }
    )
    return linedRow(draft, book, rowId)
  }
  const overtaken = (side: Side): boolean => knows(draft, rowId, side) && !standsOver(draft, rowId, side, theirs)
  // One the screen already knows was decided otherwise since asks before it is sent.
  const early = O.exists(waits, (side) => !side.live && !out && overtaken(side))
  const before = sidesOf(book, rowId)
  const asks = early || A.some(before, Side.isGood)
  // A decision that waits to be sent here is sendable, whatever a closed tab was told of the same one.
  const all = A.map(
    withSides(asks ? A.map(A.fromOption(waits), (side) => Side.make({ ...side, live: false })) : [], before),
    (side) =>
      asks && O.exists(waits, (one) => one.here === side.here && sameDecision(one.decision, side.decision))
        ? Side.make({ ...side, refused: O.none() })
        : side
  )
  // This tab's decision the server holds stays on the line while a closed tab's other decision of the row still asks:
  // it is what she picks it against, and what the server holds is hers, not somebody else's.
  const asksBeside = (side: Side): boolean =>
    side.here &&
    Side.isGood(side) &&
    A.some(
      all,
      (other) =>
        !other.here &&
        Side.isGood(other) &&
        !isHeld(draft, rowId, other) &&
        !sameDecision(other.decision, side.decision)
    )
  // A closed tab's refused decision the person decided again in this tab goes once nothing of this tab's of the row is
  // left to save: it was on the line while she decided, and her decision is on the server.
  const pendingHere = O.isSome(waits) || out || A.some(before, ownSide)
  const settledHere = (side: Side): boolean => !side.here && !Side.isGood(side) && side.overtaken && !pendingHere
  const goesAsHeld = (side: Side): boolean => isHeld(draft, rowId, side) && !asksBeside(side)
  // This tab's own the server holds leaves the line as one that waits does above: what it was sent as may still be on
  // the server (the picture may be older than a save of it whose answer was lost), so the next decision of the row
  // stands over that too, and what the server holds of it is never said as somebody else's. A refused one keeps the
  // same: the refusal says only that its own save wrote nothing, and what it stood over may be an earlier save of hers.
  const heldHere = A.filter(all, (side) => side.here && goesAsHeld(side))
  if (A.isReadonlyArrayNonEmpty(heldHere)) {
    book.sentBefore[rowId] = A.takeRight(
      eachDecision([
        ...O.match(R.get(book.sentBefore, rowId), { onNone: A.empty, onSome: identity }),
        ...A.flatMap(heldHere, (side) => side.seen)
      ]),
      overBound
    )
  }
  const sides = A.map(
    A.filter(all, (side) => !goesAsHeld(side) && !settledHere(side)),
    (side) => (Side.isGood(side) && overtaken(side) ? Side.make({ ...side, overtaken: true }) : side)
  )
  const good = A.filter(sides, Side.isGood)
  // What the server holds is an answer of its own where a side does not stand over it and none of them is it.
  // (A refused side the same as what is held asks nothing of it: it is never sent.)
  const said = A.some(good, (side) => side.overtaken) && !A.some(good, (side) => sameDecision(side.decision, theirs))
  // One decision left, and nothing asked of it: it waits again, this tab's where it has one, with what the same decision
  // of the other tabs knows. A closed tab's refused decision beside this tab's good one holds nothing; this tab's
  // refused one beside a closed tab's is the person's to pick.
  const alike = (one: Side) => (side: Side) => Side.isGood(side) && sameDecision(side.decision, one.decision)
  const first = O.orElse(
    A.findFirst(good, (side) => side.here),
    () => A.findFirst(good, () => A.every(sides, Side.isGood))
  )
  const goes =
    A.length(eachDecision(A.map(good, (side) => side.decision))) === 1 && !said && !out
      ? O.map(first, (one) =>
          A.reduce(
            A.filter(good, (side) => side !== one),
            one,
            together
          )
        )
      : O.none<Side>()
  putLine(
    book,
    rowId,
    A.filter(sides, (side) => !O.exists(first, (one) => O.isSome(goes) && alike(one)(side)))
  )
  O.map(R.get(book.lines, rowId), (line) => {
    book.lines[rowId] = Line.make({ ...line, theirs: said ? O.some(theirs) : O.none() })
  })
  if (asks) {
    putUnsent(
      book,
      rowId,
      O.map(goes, (side) => Side.make({ ...side, live: false, overtaken: false }))
    )
  }
})

/**
 * Every line as everything known now has it: before anything is sent, and after everything that happens.
 *
 * @category combinators
 */
export const lined = (draft: State): State => {
  if (O.isNone(draft.held) || draft.ended) return draft
  const next = holdsNothing(draft)
    ? draft
    : editing(draft, (book) => {
        for (const rowId of A.dedupe([...R.keys(book.lines), ...R.keys(book.unsent)])) linedRow(draft, book, rowId)
      })
  return next.stopped > 0 && R.isEmptyReadonlyRecord(next.lines) ? { ...next, stopped: 0 } : next
}
