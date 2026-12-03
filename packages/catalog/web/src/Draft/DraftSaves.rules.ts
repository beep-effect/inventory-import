/**
 * A draft's saves: what each answer of the server does to the rows that were out (what is sent is `DraftSends.rules.ts`).
 * Its package's own: the events of the draft (`DraftTransition.rules.ts`) answer through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import * as DraftState from "../Draft.state.ts"
import { confirming, holdingBack } from "./DraftConfirm.rules.ts"
import type { LineShown } from "./DraftHolds.rules.ts"
import {
  changeLatest,
  changesOf,
  editing,
  latest,
  linesShown,
  noneLive,
  ownSide,
  putLine,
  sidesOf
} from "./DraftHolds.rules.ts"
import { lined, withSides } from "./DraftLines.rules.ts"
import type { OfRow } from "./DraftNaming.rules.ts"
import { againstImport, leaving, naming } from "./DraftNaming.rules.ts"
import { dateOf, partsNamed, partsOf, withParts } from "./DraftParts.rules.ts"
import { letGo } from "./DraftPictures.rules.ts"
import { landingUnknown, outWith, sending, withoutStray } from "./DraftSends.rules.ts"

// -- Saves -----------------------------------------------------------------------------------------------------------

/** The save that was out did not get through: its rows wait, and a confirm that waited for it is not made. */
export const failing: {
  (draft: DraftState.Draft, id: number, said: DraftState.Said): DraftState.Stepped
  (id: number, said: DraftState.Said): (draft: DraftState.Draft) => DraftState.Stepped
} = dual(3, (draft: DraftState.Draft, id: number, said: DraftState.Said): DraftState.Stepped =>
  O.match(outWith(draft, id), {
    onNone: () => DraftState.only(withoutStray(draft, id)),
    onSome: (rows) =>
      DraftState.Stepped.make(
        {
          draft: { ...landingUnknown(draft, rows), confirm: DraftState.ConfirmPhase.Enum.idle },
          effects: [DraftState.DraftEffect.cases.Say.make({ what: said })]
        },
        { disableChecks: true }
      )
  })
)

/** What a save stored: its rows, without the parts the server did not apply and the rows it did not write. */
const storedOf: {
  (rows: DraftState.RowChanges, event: Answer): DraftState.RowChanges
  (event: Answer): (rows: DraftState.RowChanges) => DraftState.RowChanges
} = dual(2, (rows: DraftState.RowChanges, event: Answer): DraftState.RowChanges => {
  const since = R.fromEntries(A.map(event.decidedSince, (row) => [row.rowId, true] as const))
  const gone = partsNamed(event.notApplied)
  return R.map(
    R.filter(rows, (_change, rowId) => !R.has(since, rowId)),
    (change, rowId) => {
      const isGone = gone(rowId)
      return withParts(change, (part) => !isGone(part))
    }
  )
})

/**
 * A decision made again over one that was sent, without the parts of that one the server did not apply (a part made
 * again since is another one); the parts that stand were judged at `judgedAt`.
 */
export const withoutSentParts = (input: {
  readonly side: DraftState.Side
  readonly sent: DraftState.Side
  readonly gone: (part: string) => boolean
  readonly judgedAt: number
}): DraftState.Side => {
  const { gone, judgedAt, sent, side } = input
  const sentParts = partsOf(sent.decision)
  const carried = (part: string): boolean => A.contains(sentParts, part) && dateOf(side, part) === dateOf(sent, part)
  const decision = withParts(side.decision, (part) => !(gone(part) && carried(part)))
  const dated = (part: string) =>
    [part, carried(part) ? Math.max(dateOf(side, part), judgedAt) : dateOf(side, part)] as const
  return DraftState.Side.make({ ...side, decision, dates: decision.pipe(partsOf, A.map(dated), R.fromEntries) })
}

/** What an answer said the server holds of these rows, kept over the picture held until one of its revision is read. */
const landing: {
  (rows: DraftState.RowChanges, at: number): (draft: DraftState.Draft) => DraftState.Draft
  (draft: DraftState.Draft, rows: DraftState.RowChanges, at: number): DraftState.Draft
} = dual(3, (draft: DraftState.Draft, rows: DraftState.RowChanges, at: number): DraftState.Draft => ({
  ...noneLive(draft),
  landed: O.some({
    rows: { ...DraftState.Draft.landedRows(draft), ...rows },
    at: Math.max(at, O.match(draft.landed, { onNone: () => 0, onSome: (landed) => landed.at })),
    said: {
      ...O.match(draft.landed, { onNone: () => ({}), onSome: (landed) => landed.said }),
      ...R.map(rows, () => at)
    }
  })
}))

type Answer = DraftState.DraftEvent.SaveAnswered

/** An answer to a save nobody waits for any more (the draft ended, or was let go, with it out): what it proves. */
export const answeringStray: {
  (draft: DraftState.Draft, event: Answer): DraftState.Stepped
  (event: Answer): (draft: DraftState.Draft) => DraftState.Stepped
} = dual(2, (draft: DraftState.Draft, event: Answer): DraftState.Stepped =>
  O.match(R.get(draft.strays, `${event.id}`), {
    onNone: () => DraftState.only(draft),
    onSome: (stray) => {
      const rows = changesOf(stray.rows)
      const stored = storedOf(rows, event)
      const also: {
        (rowId: string): (side: DraftState.Side) => DraftState.Side
        (side: DraftState.Side, rowId: string): DraftState.Side
      } = dual(2, (side: DraftState.Side, rowId: string): DraftState.Side =>
        O.match(R.get(stored, rowId), {
          onNone: () => side,
          onSome: (one) => DraftState.Side.make({ ...side, seen: DraftState.eachDecision([...side.seen, one]) })
        })
      )
      const moved: DraftState.Draft = {
        ...withoutStray(draft, event.id),
        flight: O.map(draft.flight, (flight) => ({ ...flight, rows: R.map(flight.rows, also) })),
        unsent: R.map(draft.unsent, also),
        lines: R.map(draft.lines, (line, rowId) =>
          DraftState.Line.make({ ...line, sides: A.map(line.sides, (side) => also(side, rowId)) })
        )
      }
      // A row it sent that somebody decided since was not written: hers is still with her, never dropped because the
      // draft it went out from is gone. Only a row nothing has accounted for (`Stray.owed`): the closed picture held it
      // as sent, the answer was judged after that picture (in the import opened again), and she has not decided it
      // since. Where the draft has ended it is named; otherwise it is a line with theirs.
      const since = A.filter(
        event.decidedSince,
        ({ rowId, theirs }) =>
          event.revision > stray.closedAt &&
          A.contains(stray.owed, rowId) &&
          O.exists(R.get(rows, rowId), (sent) => !DraftState.sameDecision(sent, theirs))
      )
      const sent = (rowId: string): O.Option<DraftState.RowDecision> => O.flatten(R.get(rows, rowId))
      // What the server holds of each row it names as decided since, at the answer's revision.
      const decided: DraftState.RowChanges = R.fromEntries(
        A.map(
          A.filter(event.decidedSince, ({ rowId }) => R.has(rows, rowId)),
          ({ rowId, theirs }) => [rowId, theirs] as const
        )
      )
      const next: DraftState.Draft = !A.isReadonlyArrayNonEmpty(since)
        ? moved
        : moved.ended
          ? {
              ...moved,
              leftOver: leaving(
                moved,
                againstImport(
                  naming(
                    A.map(since, ({ rowId }): OfRow => [rowId, sent(rowId)]),
                    R.fromEntries(A.map(since, ({ rowId, theirs }) => [rowId, theirs] as const))
                  ),
                  moved.endedOn
                )
              )
            }
          : editing(moved, (book) => {
              for (const { rowId, theirs } of since) {
                // A decision of hers made in this tab since stands in its place. A closed tab's, taken up and waiting
                // or on its way, does not: the two are sides of one line, as when a tab is taken up beside this one's.
                const standing = [
                  ...A.fromOption(latest(book, rowId)),
                  ...A.fromOption(R.get(DraftState.Draft.flying(moved), rowId))
                ]
                if (A.some(standing, (side) => side.here)) continue
                O.map(R.get(stray.rows, rowId), (one) => {
                  // As it was sent, on the revisions it was made on (a side is never re-dated). Not written, so it put
                  // nothing there; and what somebody decided since is not seen until the line shows it to her.
                  // Beside a closed tab's decision that stands, it is the older of the two and not this tab's latest:
                  // that one's answer puts it on the line beside this, and neither takes the other's place.
                  const side = DraftState.Side.make({
                    ...one,
                    seen: [],
                    live: false,
                    here: !A.isReadonlyArrayNonEmpty(standing),
                    overtaken: false,
                    refused: O.none()
                  })
                  book.lines[rowId] = DraftState.Line.make({
                    sides: withSides([side], sidesOf(book, rowId)),
                    theirs: O.some(theirs)
                  })
                })
              }
            })
      // What it says the server holds is kept over an older picture until the newer one is read: of the rows it wrote,
      // and of those somebody decided since, so a line it draws still stands over what is known until then.
      return O.isNone(next.held) || event.revision <= DraftState.Draft.heldAt(next)
        ? DraftState.only(next)
        : DraftState.Stepped.make(
            {
              draft: landing(next, { ...stored, ...decided }, event.revision),
              effects: [DraftState.DraftEffect.cases.Ask.make({})]
            },
            { disableChecks: true }
          )
    }
  })
)

/** The answer to the save that was out: what the server holds of each of its rows now. */
export const answering: {
  (draft: DraftState.Draft, sent: DraftState.Sides, event: Answer): DraftState.Stepped
  (sent: DraftState.Sides, event: Answer): (draft: DraftState.Draft) => DraftState.Stepped
} = dual(3, (draft: DraftState.Draft, sent: DraftState.Sides, event: Answer): DraftState.Stepped => {
  const { changed, notApplied, revision } = event
  const gone = partsNamed(notApplied)
  // A row decided since, unless what the server holds of it is what was sent: a save it took before.
  const decided: DraftState.RowChanges = R.filter(
    R.fromEntries(A.map(event.decidedSince, ({ rowId, theirs }) => [rowId, theirs] as const)),
    (_theirs, rowId) => R.has(sent, rowId)
  )
  const since = R.filter(
    decided,
    (theirs, rowId) => !O.exists(R.get(sent, rowId), (side) => DraftState.sameDecision(side.decision, theirs))
  )
  const proved: DraftState.RowChanges = { ...storedOf(changesOf(sent), event), ...decided }
  // What the person decided of the same rows since they were sent stands over what the server now holds of each.
  const answered = editing(DraftState.Draft.make({ ...draft, flight: O.none() }, { disableChecks: true }), (book) => {
    for (const [rowId, side] of R.toEntries(sent)) {
      if (R.has(since, rowId)) {
        const asks: DraftState.Side = {
          ...O.match(latest(book, rowId), { onNone: () => side, onSome: identity }),
          overtaken: true,
          live: false
        }
        const others = A.filter(sidesOf(book, rowId), (one) => !ownSide(one))
        delete book.unsent[rowId]
        // What was sent, or decided since it was, can be sent: the same decision a closed tab was refused, taken up
        // while this one was out, does not make it a refused one (as with one that waits, in `lined`). She is asked.
        const isAsks = (one: DraftState.Side): boolean =>
          one.here === asks.here && DraftState.sameDecision(one.decision, asks.decision)
        putLine(
          book,
          rowId,
          A.map(withSides([asks], others), (one) =>
            isAsks(one) ? DraftState.Side.make({ ...one, refused: asks.refused }) : one
          )
        )
      } else {
        const saved = O.flatten(R.get(proved, rowId))
        const isGone = gone(rowId)
        changeLatest(book, rowId, (later) => {
          const left = withoutSentParts({ side: later, sent: side, gone: isGone, judgedAt: revision })
          return DraftState.sameDecision(left.decision, saved)
            ? O.none()
            : O.some(DraftState.Side.make({ ...left, seen: [saved] }))
        })
        // A closed tab's other decision of the row still asks beside it: what the server holds now is this tab's own,
        // and is this tab's side of the line, never said as somebody else's.
        const closedAsks = A.some(
          sidesOf(book, rowId),
          (one) => !one.here && DraftState.Side.isGood(one) && !DraftState.sameDecision(one.decision, saved)
        )
        if (O.isNone(latest(book, rowId)) && closedAsks) {
          const own: DraftState.Side = DraftState.Side.make({
            ...side,
            decision: saved,
            seen: [saved],
            live: false,
            overtaken: false,
            here: true
          })
          putLine(book, rowId, withSides([own], sidesOf(book, rowId)))
        }
      }
    }
  })
  const moved = O.match(answered.held, {
    // No picture to move on: the rows wait over whatever is read next.
    onNone: (): DraftState.Stepped =>
      DraftState.Stepped.make(
        { draft: landing(answered, proved, revision), effects: [DraftState.DraftEffect.cases.Ask.make({})] },
        { disableChecks: true }
      ),
    onSome: (held): DraftState.Stepped => {
      // A picture read after the save is already held: the rows are in it.
      if (revision <= held.revision) return DraftState.only(answered)
      // This save moved the draft, to the next revision after the one held: nobody else saved in between, so the
      // picture moves on by the person's own rows, with no request. A save that changed nothing moved nothing: its
      // revision is somebody else's, and says nothing of what the picture held lacks.
      if (changed && revision === held.revision + 1 && O.isNone(answered.landed)) {
        // A row the server answered with what the picture already holds (decided since, with nothing in it) keeps the
        // picture's own word for it.
        const moves = R.filter(
          proved,
          (change, rowId) => !(R.has(decided, rowId) && DraftState.sameDecision(change, R.get(held.decisions, rowId)))
        )
        const picture = DraftState.Picture.make(
          { revision, decisions: DraftState.over(held.decisions, moves) },
          { disableChecks: true }
        )
        return DraftState.Stepped.make(
          {
            draft: { ...answered, held: O.some(picture) },
            effects: [DraftState.DraftEffect.cases.Put.make(picture, { disableChecks: true })]
          },
          { disableChecks: true }
        )
      }
      // Somebody else saved in between, or the save changed nothing and the draft is further on than the picture held:
      // that picture is behind. The rows stay on screen over it, and the import is asked again, at once.
      return DraftState.Stepped.make(
        { draft: landing(answered, proved, revision), effects: [DraftState.DraftEffect.cases.Ask.make({})] },
        { disableChecks: true }
      )
    }
  })
  // A SKU the person typed may belong to an item that is already there: ask the server which are, once it has the
  // SKU. What is still on its way or unsent is not asked about yet: the answer would not have it.
  const typed = DraftState.typedSkus(DraftState.Draft.known(moved.draft))
  const effects: ReadonlyArray<DraftState.DraftEffect> = [
    ...moved.effects,
    ...(A.isReadonlyArrayNonEmpty(notApplied)
      ? [
          DraftState.DraftEffect.cases.Say.make({
            what: DraftState.Said.cases.AcceptsTakenBack.make({ accepts: notApplied })
          })
        ]
      : DraftState.none),
    ...(draft.onScreen || R.isEmptyReadonlyRecord(since)
      ? DraftState.none
      : saidOf(linesShown(moved.draft), R.keys(since))),
    ...(typed === draft.typed ? DraftState.none : [DraftState.DraftEffect.cases.Ask.make({})])
  ]
  const next = lined({ ...moved.draft, typed })
  if (next.confirm !== DraftState.ConfirmPhase.Enum.waiting)
    return DraftState.thenStep(
      DraftState.thenStep(DraftState.Stepped.make({ draft: next, effects }, { disableChecks: true }), sending),
      (after) => DraftState.only(letGo(after))
    )
  // The confirm that waited for this save goes now, on the picture the save left, when that picture is the person's
  // own doing: moved on by this save alone, or not moved at all, and no picture later than the save's own came while
  // it waited. Otherwise the import changed in between, and the confirm is held back: read already when the later
  // picture is the one held, and otherwise once the screen holds the picture this save left. A line stops it first.
  const later = O.exists(next.seenWhileWaiting, (seen) => seen > revision)
  const own = O.isNone(next.landed) && !A.isReadonlyArrayNonEmpty(notApplied) && !later
  if (own || !R.isEmptyReadonlyRecord(next.lines)) {
    return DraftState.thenStep(
      DraftState.thenStep(DraftState.Stepped.make({ draft: next, effects }, { disableChecks: true }), confirming),
      (after) => (after.confirm === DraftState.ConfirmPhase.Enum.idle ? sending(after) : DraftState.only(after))
    )
  }
  const heldBack = holdingBack(next, { until: revision, accepts: notApplied, said: O.none() })
  const read = O.exists(heldBack.heldBack, (why) => why.read)
  return DraftState.thenStep(
    DraftState.Stepped.make(
      { draft: heldBack, effects: read ? effects : [...effects, DraftState.DraftEffect.cases.Ask.make({})] },
      { disableChecks: true }
    ),
    sending
  )
})

/** Rows not written because they were decided otherwise, said off the review by what their lines can say of them. */
const saidOf: {
  (rows: ReadonlyArray<string>): (lines: Readonly<Record<string, LineShown>>) => ReadonlyArray<DraftState.DraftEffect>
  (lines: Readonly<Record<string, LineShown>>, rows: ReadonlyArray<string>): ReadonlyArray<DraftState.DraftEffect>
} = dual(
  2,
  (lines: Readonly<Record<string, LineShown>>, rows: ReadonlyArray<string>): ReadonlyArray<DraftState.DraftEffect> => {
    const saidSince = (rowId: string): boolean => O.exists(R.get(lines, rowId), (line) => line.since)
    const since = A.filter(rows, saidSince)
    const saved = A.filter(rows, (rowId) => !saidSince(rowId))
    return [
      ...(A.isReadonlyArrayNonEmpty(since)
        ? [DraftState.DraftEffect.cases.Say.make({ what: DraftState.Said.cases.DecidedSince.make({ rows: since }) })]
        : DraftState.none),
      ...(A.isReadonlyArrayNonEmpty(saved)
        ? [DraftState.DraftEffect.cases.Say.make({ what: DraftState.Said.cases.SavedOtherwise.make({ rows: saved }) })]
        : DraftState.none)
    ]
  }
)
