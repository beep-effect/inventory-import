/**
 * The person's own presses on a draft: a row decided, a side of a line picked, kept decisions taken up.
 * Its package's own: the events of the draft (`DraftTransition.rules.ts`) take a press through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { eachDecision, flying, hasDecision, heldAt, known, only, sameDecision } from "./Draft.rules.ts"
import { overBound } from "./DraftHolds.data.ts"
import type { Book } from "./DraftHolds.rules.ts"
import { editing, isHeld, knownOf, latest, putLine, putUnsent, shown, shownSide, sidesOf } from "./DraftHolds.rules.ts"
import { withSides } from "./DraftLines.rules.ts"
import { againstImport, decisionsIn, joined, leaving, saidByImport } from "./DraftNaming.rules.ts"
import { datesOf } from "./DraftParts.rules.ts"
import { sending } from "./DraftSends.rules.ts"
import { Intent } from "./values/Intent.value.ts"
import { Keep } from "./values/Keep.value.ts"
import { Line } from "./values/Line.value.ts"
import type { LinePick } from "./values/LinePick.value.ts"
import { Said } from "./values/Said.value.ts"
import { Side } from "./values/Side.value.ts"
import type { RowDecision } from "./values/State.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"
import type { Waiting } from "./values/Waiting.value.ts"

// -- The person's own presses ----------------------------------------------------------------------------------------

const earlierSends: {
  (book: Book, rowId: string): Side["seen"]
  (rowId: string): (book: Book) => Side["seen"]
} = dual(2, (book: Book, rowId: string): Side["seen"] => R.get(book.sentBefore, rowId).pipe(O.toArray, A.flatten))

/**
 * The person decided one row: it waits, or it is this tab's side of the row's line where a closed tab's still asks.
 *
 * @category combinators
 */
export const deciding: {
  /**
   * Data-first. Queueing an accepted field for the next save.
   *
   * **Example** (Queueing an accepted field for the next save)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { deciding } from "@inventory/catalog-web/Draft/DraftPresses.rules"
   * import { type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   * const choice = O.some(decisionOf({ accepted: ["uom"] }))
   *
   * deciding(State.make({}), book, "row-1", choice)
   * R.keys(book.unsent) // => ["row-1"]
   * ```
   */
  (draft: State, book: Book, rowId: string, decision: O.Option<RowDecision>): void
  /**
   * Data-last. Dropping a pending change when the reviewer restores the server value.
   *
   * **Example** (Dropping a pending change when the reviewer restores the server value)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { deciding } from "@inventory/catalog-web/Draft/DraftPresses.rules"
   * import { type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   * const choice = O.some(decisionOf({ accepted: ["uom"] }))
   *
   * deciding(book, "row-1", choice)(State.make({}))
   * deciding(book, "row-1", O.none())(State.make({}))
   * R.keys(book.unsent) // => []
   * ```
   */
  (book: Book, rowId: string, decision: O.Option<RowDecision>): (draft: State) => void
} = dual(4, (draft: State, book: Book, rowId: string, decision: O.Option<RowDecision>): void => {
  const at = heldAt(draft)
  const theirs = knownOf(draft, rowId)
  const out = R.get(flying(draft), rowId)
  const waits = R.get(book.unsent, rowId)
  // The decision this one rests on: the one the screen showed, where it is hers and not on the server yet.
  const rests = O.orElse(
    O.orElse(waits, () => shownSide(draft, rowId)),
    () => out
  )
  // A closed tab's refused decision is decided again by this one: it stays on the line until this one is saved.
  const rest = A.map(
    A.filter(sidesOf(book, rowId), (one) => !one.here),
    (one) => (Side.isGood(one) ? one : { ...one, overtaken: true })
  )
  const replaced = A.filter(sidesOf(book, rowId), (one) => one.here)
  const side = Side.make({
    decision,
    // Made over one of hers that waits, on the revision that one was made on: a closed tab's may be newer than the
    // picture this tab holds, and the screen never takes that older picture for news about it.
    madeOn: O.match(rests, { onNone: () => at, onSome: (one) => one.madeOn }),
    dates: datesOf(rests, decision, at),
    // Over what the server was known to hold when she began; where her earlier one was not shown (refused, or decided
    // since), over what the screen showed instead, and what the earlier one may have left there. Pressed on a screen
    // that showed what the server holds, it stands over that too: she saw it.
    // A decision of hers that is out may be on the server by the time this one goes. What this tab sent of the row
    // before, and may be on the server, is carried over whatever this one rests on (a closed tab's taken up included):
    // it is let go below, and her earlier write is never said as somebody else's. So is what a save the draft no
    // longer waits for carried of the row (it went out before the import closed, and may land once it is reopened).
    seen: eachDecision([
      ...O.match(rests, {
        onNone: () => [theirs, ...A.flatMap(replaced, (one) => one.seen)],
        onSome: (one) => [...one.seen, ...(sameDecision(R.get(shown(draft), rowId), theirs) ? [theirs] : [])]
      }),
      ...earlierSends(book, rowId),
      ...A.map(A.fromOption(out), (one) => one.decision),
      ...A.filterMap(
        R.values(draft.strays),
        Filter.fromPredicateOption((stray) => O.map(R.get(stray.rows, rowId), (one) => one.decision))
      )
    ]),
    // Made over one of hers that waited, it waited too.
    live: O.match(rests, {
      onNone: () => O.isSome(draft.held) && O.isNone(draft.landed),
      onSome: (one) => one.live
    }),
    here: true,
    overtaken: false,
    refused: O.none()
  })
  // Decided back to what the server is known to hold, with nothing sent that says otherwise: there is nothing to send (a
  // clear would take back a decision somebody else may have made on that row since).
  const undone = O.isNone(out) && Eq.equals(decision, theirs) && A.every(side.seen, (one) => Eq.equals(one, decision))
  delete book.sentBefore[rowId]
  const own = undone ? O.none<Side>() : O.some(side)
  if (A.some(rest, Side.isGood)) {
    delete book.unsent[rowId]
    putLine(book, rowId, [...A.map(A.fromOption(own), (one) => ({ ...one, live: false })), ...rest])
  } else {
    putLine(book, rowId, rest)
    putUnsent(book, rowId, own)
  }
})

/**
 * One line settled by the person's pick; the other answers on it, which it names, are let go. A side is sent as the
 * person's decision: on the revision it was made on (never re-dated), over what its own tab knows the server may hold
 * and what the line showed the server to hold. A refused side is never sent: it stays, alone, until it is dismissed or
 * the row is decided again. A pick the line does not have changes nothing, nor one made while this tab's decision of the
 * row is on its way.
 *
 * @category combinators
 */
export const picking: {
  /**
   * Data-first. Removing a row history after choosing the saved decision.
   *
   * **Example** (Removing a row history after choosing the saved decision)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { picking } from "@inventory/catalog-web/Draft/DraftPresses.rules"
   * import { type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
   * import { Keep } from "@inventory/catalog-web/Draft/values/Keep.value"
   * import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   * book.lines["row-1"] = Line.make({ sides: [side], theirs: O.none() })
   *
   * const pick = LinePick.make({ rowId: "row-1", keep: Keep.cases.Theirs.make({}) })
   * picking(State.make({}), book, pick)
   * R.keys(book.lines) // => []
   * ```
   */
  (draft: State, book: Book, pick: LinePick): void
  /**
   * Data-last. Settling a different row leaves this history in place.
   *
   * **Example** (Settling a different row leaves this history in place)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { picking } from "@inventory/catalog-web/Draft/DraftPresses.rules"
   * import { type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
   * import { Keep } from "@inventory/catalog-web/Draft/values/Keep.value"
   * import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   * book.lines["row-1"] = Line.make({ sides: [side], theirs: O.none() })
   *
   * const pick = LinePick.make({ rowId: "row-2", keep: Keep.cases.Theirs.make({}) })
   * picking(book, pick)(State.make({}))
   * R.keys(book.lines) // => ["row-1"]
   * ```
   */
  (book: Book, pick: LinePick): (draft: State) => void
} = dual(3, (draft: State, book: Book, { keep, rowId }: LinePick): void => {
  // This tab's decision of the row is on its way: its answer may change what the server holds, and a pick made now
  // could be undone by it. The line's picks wait for that answer (`lineSentence`), and a press made anyway does nothing.
  if (R.has(flying(draft), rowId)) return
  const line = R.get(book.lines, rowId)
  const sides = sidesOf(book, rowId)
  // What the sides let go may have put on the server: this tab's, and what a closed tab sent whose fate is not known.
  const mayHold = (one: Side): ReadonlyArray<O.Option<RowDecision>> =>
    one.here ? one.seen : hasDecision(one.seen, one.decision) ? [one.decision] : []
  // What is saved stays: the line goes, and what its sides may have put on the server is remembered.
  const keepSaved = (): void => {
    book.sentBefore[rowId] = A.takeRight(
      eachDecision([...earlierSends(book, rowId), ...A.flatMap(sides, mayHold)]),
      overBound
    )
    delete book.lines[rowId]
  }
  Keep.match(keep, {
    Theirs: keepSaved,
    Side: ({ decision }) =>
      void O.map(
        A.findFirst(sides, (side) => sameDecision(side.decision, decision)),
        (side) => {
          if (!Side.isGood(side)) {
            book.lines[rowId] = Line.make({ sides: [side], theirs: O.none() })
            return
          }
          // This tab's decision the server holds already: picking it keeps what is saved, and sends nothing.
          if (side.here && isHeld(draft, rowId, side)) return keepSaved()
          const theirs = knownOf(draft, rowId)
          const said =
            O.exists(line, (one) => O.isSome(one.theirs)) || A.some(sides, (one) => sameDecision(one.decision, theirs))
          delete book.lines[rowId]
          // Over what its own tab knows the server may hold, what the line showed it to hold, and what the other sides
          // she lets go may have put there (a closed tab's sent, its fate not known): never what another tab only saw.
          const others = A.flatMap(
            A.filter(sides, (one) => one !== side),
            mayHold
          )
          // Picking a side is a new decision here. Keep earlier sends with that decision across a reload.
          const earlier = earlierSends(book, rowId)
          delete book.sentBefore[rowId]
          book.unsent[rowId] = {
            ...side,
            seen: eachDecision([...side.seen, ...(said ? [theirs] : []), ...others, ...earlier]),
            // Hers from this tab now, whichever tab made it: this tab sends it.
            here: true,
            overtaken: false,
            live: false
          }
        }
      )
  })
})

/**
 * One row of a tab's entry, taken up, and none of its decisions lost, whatever this tab holds of the row: with nothing
 * of it here, the row is as it was there; beside a decision or a line of this tab's, each is a side of the row's line,
 * unless it is the same decision.
 */
const takingUp: {
  (draft: State, row: { readonly rowId: string; readonly kept: Waiting; readonly here: boolean }): (book: Book) => void
  (book: Book, draft: State, row: { readonly rowId: string; readonly kept: Waiting; readonly here: boolean }): void
} = dual(
  3,
  (book: Book, draft: State, row: { readonly rowId: string; readonly kept: Waiting; readonly here: boolean }): void => {
    const { here, kept, rowId } = row
    const own = latest(book, rowId)
    const out = R.get(flying(draft), rowId)
    const line = sidesOf(book, rowId)
    const asHere = (side: Side): Side => Side.make({ ...side, here: here && side.here && O.isNone(own), live: false })
    const waits = A.map(A.fromOption(R.get(kept.rows, rowId)), asHere)
    const sides = A.map(sidesOf(kept, rowId), asHere)
    if (O.isNone(own) && O.isNone(out) && !A.isReadonlyArrayNonEmpty(line)) {
      putUnsent(book, rowId, A.head(waits))
      putLine(book, rowId, sides)
      return
    }
    // Beside this tab's own, which stays what it is until the line asks (`lined`): each is a side of the row's line, the
    // same decision as this tab's too, so that it is still there if this tab decides the row again.
    putLine(book, rowId, withSides(line, [...waits, ...sides]))
  }
)

/**
 * What a tab kept, taken up: never dropped without a word.
 *
 * @category combinators
 */
export const takingUpAll: {
  /**
   * Data-first. Restoring this tab’s waiting row as a local decision.
   *
   * **Example** (Restoring this tab’s waiting row as a local decision)
   *
   * ```ts
   * import { takingUpAll } from "@inventory/catalog-web/Draft/DraftPresses.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const kept = Waiting.make({ rows: { "row-1": side }, lines: {}, confirms: O.none(), leftOver: O.none() })
   *
   * takingUpAll(State.make({}), kept, true).state.unsent["row-1"]?.here // => true
   * ```
   */
  (draft: State, kept: Waiting, here: boolean): Stepped
  /**
   * Data-last. Marking a row taken over from a different tab.
   *
   * **Example** (Marking a row taken over from a different tab)
   *
   * ```ts
   * import { takingUpAll } from "@inventory/catalog-web/Draft/DraftPresses.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const kept = Waiting.make({ rows: { "row-1": side }, lines: {}, confirms: O.none(), leftOver: O.none() })
   *
   * takingUpAll(kept, false)(State.make({})).state.unsent["row-1"]?.here // => false
   * ```
   */
  (kept: Waiting, here: boolean): (draft: State) => Stepped
} = dual(3, (draft: State, kept: Waiting, here: boolean): Stepped => {
  const theirs = decisionsIn(kept)
  // Into a draft that ended, the rows its closed picture does not hold are left over, named by the result.
  if (draft.ended) {
    return only({
      ...draft,
      leftOver: leaving(draft, againstImport(theirs, draft.endedOn)),
      saidByClose: joined([draft.saidByClose, saidByImport(theirs, draft.endedOn)])
    })
  }
  // Rows a closed import left over, or of an import confirmed since, are named and let go: never sent.
  const outlived =
    O.isSome(kept.leftOver) || O.exists(kept.confirms, (before) => O.exists(draft.confirms, (now) => now > before))
  if (outlived) {
    return Stepped.make({
      state: draft,
      intents: A.map(A.fromOption(againstImport(theirs, known(draft))), (what) =>
        Intent.cases.Say.make({ what: Said.cases.Outlived.make(what) })
      )
    })
  }
  const taken = editing(draft, (book) => {
    for (const rowId of A.dedupe([...R.keys(kept.rows), ...R.keys(kept.lines)])) {
      takingUp(book, draft, { rowId, kept, here })
    }
  })
  const next = { ...taken, confirms: O.orElse(taken.confirms, () => kept.confirms) }
  // With no picture held yet, the first one sends them.
  return O.isSome(draft.held) ? sending(next) : only(next)
})
