/**
 * What a draft holds and knows of the server: the rows out and landed, each row's sides, the book they change in, and
 * what the screen shows of them. Its package's own: every transition of the draft (`step`, in `Draft.rules.ts`) reads
 * and changes a draft through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import * as DraftState from "../Draft.state.ts"
import { partsOf, withParts } from "./draftParts.ts"

export const noSides: DraftState.Sides = {}
export const noRows: DraftState.RowChanges = {}

/** The person's decisions, without when and over what they were made. */
export const changesOf = (sides: DraftState.Sides): DraftState.RowChanges => R.map(sides, (side) => side.decision)

/** What the server is known to hold of one row. */
export const knownOf: {
  (draft: DraftState.Draft, rowId: string): O.Option<DraftState.RowDecision>
  (rowId: string): (draft: DraftState.Draft) => O.Option<DraftState.RowDecision>
} = dual(2, (draft: DraftState.Draft, rowId: string): O.Option<DraftState.RowDecision> =>
  O.match(R.get(DraftState.Draft.landedRows(draft), rowId), {
    onNone: () => R.get(DraftState.Draft.heldDecisions(draft), rowId),
    onSome: identity
  })
)

/** The revision what is known of a row was said at: by an answer since the picture held, or by that picture. */
export const rowSaidAt: {
  (draft: DraftState.Draft, rowId: string): number
  (rowId: string): (draft: DraftState.Draft) => number
} = dual(2, (draft: DraftState.Draft, rowId: string): number =>
  O.match(draft.landed, {
    onNone: () => DraftState.Draft.heldAt(draft),
    onSome: (landed) =>
      R.has(landed.rows, rowId)
        ? O.match(R.get(landed.said, rowId), { onNone: () => landed.at, onSome: identity })
        : DraftState.Draft.heldAt(draft)
  })
)

/** True when what is known of a row is no older than the picture the decision was made on. */
export const knows: {
  (draft: DraftState.Draft, rowId: string, side: DraftState.Side): boolean
  (rowId: string, side: DraftState.Side): (draft: DraftState.Draft) => boolean
} = dual(
  3,
  (draft: DraftState.Draft, rowId: string, side: DraftState.Side): boolean => side.madeOn <= rowSaidAt(draft, rowId)
)

/** True when a match took parts of a decision back, and this is what it left of it. */
const leftByMatch: {
  (after: O.Option<DraftState.RowDecision>): (before: O.Option<DraftState.RowDecision>) => boolean
  (before: O.Option<DraftState.RowDecision>, after: O.Option<DraftState.RowDecision>): boolean
} = dual(2, (before: O.Option<DraftState.RowDecision>, after: O.Option<DraftState.RowDecision>): boolean => {
  const left = partsOf(after)
  return DraftState.sameDecision(
    withParts(before, (part) => A.contains(left, part)),
    after
  )
})

/**
 * True when what the server holds of a row is, as far as this tab can tell, what this decision stands over: one of the
 * decisions the server may hold of it from this tab, or what a match has left of one: a match that took it back from
 * what was stored, or any match the import had, whose parts the server did not apply when an earlier decision reached
 * it (a save whose answer was lost). The screen knows neither which field a match was of nor on which revision each
 * earlier decision was made, so it takes any part gone where a match was as gone by it; the server, which knows, has
 * the last word when the row is sent. Values do not say who wrote them: a colleague's equal decision reads the same.
 */
export const ownEarlier: {
  (draft: DraftState.Draft, rowId: string, side: DraftState.Side, theirs: O.Option<DraftState.RowDecision>): boolean
  (rowId: string, side: DraftState.Side, theirs: O.Option<DraftState.RowDecision>): (draft: DraftState.Draft) => boolean
} = dual(
  4,
  (draft: DraftState.Draft, rowId: string, side: DraftState.Side, theirs: O.Option<DraftState.RowDecision>): boolean =>
    DraftState.hasDecision(side.seen, theirs) ||
    ((A.some(draft.takenBack, (taken) => taken.revision > side.madeOn && A.contains(taken.rows, rowId)) ||
      A.some(draft.matches, (match) => match > 0)) &&
      A.some(side.seen, (before) => leftByMatch(before, theirs)))
)

/**
 * True when what the server holds of a row is what this decision stands over, so nobody decided the row since: one of
 * the decisions the server may hold of it, or what a match since has left of one. The server has the last word when the
 * row is sent; this is what the screen says before that.
 */
export const standsOver: {
  (draft: DraftState.Draft, rowId: string, side: DraftState.Side, theirs: O.Option<DraftState.RowDecision>): boolean
  (rowId: string, side: DraftState.Side, theirs: O.Option<DraftState.RowDecision>): (draft: DraftState.Draft) => boolean
} = dual(
  4,
  (draft: DraftState.Draft, rowId: string, side: DraftState.Side, theirs: O.Option<DraftState.RowDecision>): boolean =>
    !side.overtaken && ownEarlier(draft, rowId, side, theirs)
)

/**
 * True when the server holds this decision, for certain: no other decision of the row was sent whose fate is not known
 * (such a one may have been written since the picture that says so).
 */
export const isHeld: {
  (draft: DraftState.Draft, rowId: string, side: DraftState.Side): boolean
  (rowId: string, side: DraftState.Side): (draft: DraftState.Draft) => boolean
} = dual(
  3,
  (draft: DraftState.Draft, rowId: string, side: DraftState.Side): boolean =>
    knows(draft, rowId, side) &&
    DraftState.sameDecision(side.decision, knownOf(draft, rowId)) &&
    A.every(A.drop(side.seen, 1), (one) => DraftState.sameDecision(one, side.decision))
)

/** The decisions that wait and the lines, changed row by row: copied once, however many rows change. */
export interface Book {
  readonly unsent: Record<string, DraftState.Side>
  readonly lines: Record<string, DraftState.Line>
  readonly sentBefore: Record<string, ReadonlyArray<O.Option<DraftState.RowDecision>>>
}

export const editing: {
  (draft: DraftState.Draft, edit: (book: Book) => void): DraftState.Draft
  (edit: (book: Book) => void): (draft: DraftState.Draft) => DraftState.Draft
} = dual(2, (draft: DraftState.Draft, edit: (book: Book) => void): DraftState.Draft => {
  const book: Book = { unsent: { ...draft.unsent }, lines: { ...draft.lines }, sentBefore: { ...draft.sentBefore } }
  edit(book)
  return DraftState.Draft.make({ ...draft, ...book }, { disableChecks: true })
})

/** The sides of a row's line: none where it has no line. */
export const sidesOf: {
  (book: Pick<DraftState.Draft, "lines">, rowId: string): ReadonlyArray<DraftState.Side>
  (rowId: string): (book: Pick<DraftState.Draft, "lines">) => ReadonlyArray<DraftState.Side>
} = dual(2, (book: Pick<DraftState.Draft, "lines">, rowId: string): ReadonlyArray<DraftState.Side> =>
  O.match(R.get(book.lines, rowId), { onNone: () => [], onSome: (line) => line.sides })
)

/** A row's decision among those that wait: none where it has none any more. */
export const putUnsent: {
  (book: Book, rowId: string, side: O.Option<DraftState.Side>): void
  (rowId: string, side: O.Option<DraftState.Side>): (book: Book) => void
} = dual(3, (book: Book, rowId: string, side: O.Option<DraftState.Side>): void => {
  if (O.isSome(side)) book.unsent[rowId] = side.value
  else delete book.unsent[rowId]
})

/** A row's sides on its line: no line where there are none. */
export const putLine: {
  (book: Book, rowId: string, sides: ReadonlyArray<DraftState.Side>): void
  (rowId: string, sides: ReadonlyArray<DraftState.Side>): (book: Book) => void
} = dual(3, (book: Book, rowId: string, sides: ReadonlyArray<DraftState.Side>): void => {
  if (A.isReadonlyArrayNonEmpty(sides)) {
    book.lines[rowId] = DraftState.Line.make(
      { sides, theirs: O.flatMap(R.get(book.lines, rowId), (line) => line.theirs) },
      { disableChecks: true }
    )
  } else delete book.lines[rowId]
})

/** This tab's own side of a line that can be sent. */
export const ownSide = (side: DraftState.Side): boolean => side.here && DraftState.Side.isGood(side)

/**
 * The person's decision of a row that came after the one that is out: waiting behind it, or on the row's line. None
 * where the one that is out is the latest.
 */
export const latest: {
  (book: Pick<DraftState.Draft, "unsent" | "lines">, rowId: string): O.Option<DraftState.Side>
  (rowId: string): (book: Pick<DraftState.Draft, "unsent" | "lines">) => O.Option<DraftState.Side>
} = dual(2, (book: Pick<DraftState.Draft, "unsent" | "lines">, rowId: string): O.Option<DraftState.Side> =>
  O.orElse(R.get(book.unsent, rowId), () => A.findFirst(sidesOf(book, rowId), ownSide))
)

/** The decision that came after the one that is out, changed where it is: gone where `change` says none. */
export const changeLatest: {
  (book: Book, rowId: string, change: (side: DraftState.Side) => O.Option<DraftState.Side>): void
  (rowId: string, change: (side: DraftState.Side) => O.Option<DraftState.Side>): (book: Book) => void
} = dual(3, (book: Book, rowId: string, change: (side: DraftState.Side) => O.Option<DraftState.Side>): void =>
  O.match(R.get(book.unsent, rowId), {
    onSome: (side) => putUnsent(book, rowId, change(side)),
    onNone: () =>
      putLine(
        book,
        rowId,
        A.getSomes(A.map(sidesOf(book, rowId), (side) => (ownSide(side) ? change(side) : O.some(side))))
      )
  })
)

/** This tab's own side of a line, where it stands over what the server holds: the screen shows it. */
export const shownSide: {
  (draft: DraftState.Draft, rowId: string): O.Option<DraftState.Side>
  (rowId: string): (draft: DraftState.Draft) => O.Option<DraftState.Side>
} = dual(2, (draft: DraftState.Draft, rowId: string): O.Option<DraftState.Side> =>
  A.findFirst(sidesOf(draft, rowId), (side) => ownSide(side) && standsOver(draft, rowId, side, knownOf(draft, rowId)))
)

/** Settled, and with no line: nothing of the person's is in this draft but what the server has. */
export const holdsNothing = (draft: DraftState.Draft): boolean =>
  DraftState.settled(draft) && R.isEmptyReadonlyRecord(draft.lines)

/** None of the rows that wait is live any more: somebody saved since they were pressed, or it is not known. */
export const noneLive = (draft: DraftState.Draft): DraftState.Draft => ({
  ...draft,
  unsent: R.map(draft.unsent, (side) => DraftState.Side.make({ ...side, live: false }))
})

/**
 * A newer picture came: none of the rows that wait or are on their way is live any more. A decision she makes over one
 * on its way rests on it, and her screen showed her own decision there, never what the picture holds: whoever saved
 * that, a colleague's decision that reads as hers or what a match left of hers, the screen cannot tell. It goes over
 * what it was pressed on, and the server, which knows who decided and saved the row, judges it.
 */
export const noneLiveSince = (draft: DraftState.Draft): DraftState.Draft => ({
  ...noneLive(draft),
  flight: O.map(draft.flight, (flight) => ({
    ...flight,
    rows: R.map(flight.rows, (side) => DraftState.Side.make({ ...side, live: false }))
  }))
})

/** She decided these rows again: a stray's answer owes nothing of them any more, whatever became of that decision. */
export const decidedAgain: {
  (draft: DraftState.Draft, rows: ReadonlyArray<string>): DraftState.Draft
  (rows: ReadonlyArray<string>): (draft: DraftState.Draft) => DraftState.Draft
} = dual(2, (draft: DraftState.Draft, rows: ReadonlyArray<string>): DraftState.Draft =>
  R.isEmptyReadonlyRecord(draft.strays)
    ? draft
    : {
        ...draft,
        strays: R.map(draft.strays, (stray) => ({
          ...stray,
          owed: A.filter(stray.owed, (rowId) => !A.contains(rows, rowId))
        }))
      }
)

/** The most decisions a row may name as what it may be written over, as the contract bounds it. */
export const overBound = 50

// -- What the screen shows -------------------------------------------------------------------------------------------

/** The person's changes that are not in a picture the screen has read yet, the latest over the earliest. */
export const mine = (draft: DraftState.Draft): DraftState.RowChanges => ({
  ...DraftState.Draft.landedRows(draft),
  ...changesOf(DraftState.Draft.flying(draft)),
  ...changesOf(draft.unsent),
  ...R.getSomes(R.map(draft.lines, (_line, rowId) => O.map(shownSide(draft, rowId), (side) => side.decision)))
})

/** What the screen shows: the server's decisions as held, with the person's own changes over them. */
export const shown = (draft: DraftState.Draft): SavedDecisions =>
  DraftState.over(DraftState.Draft.heldDecisions(draft), mine(draft))

/**
 * A line as the screen draws it, with this tab's decision of the row that is on its way (`going`: the line's picks wait
 * for its answer, which may change what the server holds), and whether what the server holds is somebody else's or
 * another tab's (`since`). It is not where this tab's own decision of the row stands over it: the server holds, as far
 * as this tab can tell, an earlier decision of the person's or what a match left of one, and could not tell it from
 * somebody else's. The line then says what is saved, and not who saved it.
 */
export interface LineShown extends Pick<DraftState.Line, "sides" | "theirs"> {
  readonly going: O.Option<O.Option<DraftState.RowDecision>>
  readonly since: boolean
}

/** The lines above the review, as the screen draws them. */
export const linesShown = (draft: DraftState.Draft): Readonly<Record<string, LineShown>> =>
  R.map(draft.lines, (line, rowId) => ({
    ...line,
    going: O.map(R.get(DraftState.Draft.flying(draft), rowId), (side) => side.decision),
    // Said as somebody else's or another tab's only against a decision of this tab's that does not stand over it, over
    // a picture that says what the matches took back: with none, this tab may have written it itself, and the line
    // says what is saved. An answer newer than the picture held says what is stored, not what a match in between took
    // back of hers: until a picture of that revision is read, the line says what is saved too.
    since: O.exists(line.theirs, (theirs) => {
      const own = A.filter(line.sides, (side) => side.here && DraftState.Side.isGood(side))
      return (
        O.isSome(draft.held) &&
        rowSaidAt(draft, rowId) <= DraftState.Draft.heldAt(draft) &&
        A.isReadonlyArrayNonEmpty(own) &&
        !A.some(own, (side) =>
          ownEarlier(
            draft,
            rowId,
            DraftState.Side.make({
              ...side,
              seen: [...side.seen, ...O.match(R.get(draft.sentBefore, rowId), { onNone: A.empty, onSome: identity })]
            }),
            theirs
          )
        )
      )
    })
  }))
