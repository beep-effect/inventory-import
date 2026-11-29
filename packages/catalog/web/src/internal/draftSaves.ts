/**
 * A draft's saves: what is sent, and what each answer of the server does to the rows that were out.
 * Its package's own: the events of `Draft.state.ts` (`draftEvents.ts`) send and answer through it.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import {
  DraftEffect,
  Said,
  deltaOf,
  eachDecision,
  linesShown,
  none,
  only,
  over,
  sameDecision,
  thenStep as then,
  typedSkus
} from "../Draft.state.ts"
import type { Draft, DraftEvent, LineShown, RowChanges, RowDecision, Side, Sides, Stepped } from "../Draft.state.ts"
import { dateOf, firstSent, matchWithin, oldestOf, partsNamed, partsOf, withParts } from "./draftParts.ts"
import {
  changeLatest,
  changesOf,
  editing,
  flying,
  heldAt,
  isGood,
  known,
  landedRows,
  latest,
  noneLive,
  ownSide,
  putLine,
  sidesOf
} from "./draftHolds.ts"
import { lined, withSides } from "./draftLines.ts"
import { againstImport, leaving, naming } from "./draftNaming.ts"
import type { OfRow } from "./draftNaming.ts"
import { confirming, holdingBack } from "./draftConfirm.ts"
import { letGo } from "./draftPictures.ts"

// -- Saves -----------------------------------------------------------------------------------------------------------

/** The most decisions a row may name as what it may be written over, as the contract bounds it. */
export const overBound = 50

/**
 * What a row that waited may be written over: what the server may hold of it from this tab (`Side.seen`), the decision
 * sent before and still of a fate not known among them, so a save of hers partly written (a part not applied, or taken
 * back by a match since) and whose answer was lost is found as hers. The server judges each named decision with what a
 * match, or the save itself, did not apply of it. A decision never sent is never named: a first send names only what
 * the server was known to hold. Named by value, a colleague's decision equal to one of these is written over as hers;
 * the server cannot tell the two apart.
 */
const overOf = (side: Side): ReadonlyArray<O.Option<RowDecision>> => A.takeRight(eachDecision(side.seen), overBound)

/** Sends what waits when nothing is out: one save carries every row changed since the last one was sent. */
export const sending = (input: Draft): Stepped => {
  const draft = lined(input)
  if (O.isSome(draft.flight) || R.isEmptyReadonlyRecord(draft.unsent)) return only(draft)
  // With no picture held (the draft was let go, and the step has not read the import since) nothing says whether the
  // import can still be decided; nor while a picture is awaited after a confirm that was refused or lost.
  if (O.isNone(draft.held) || draft.waitsForPicture) return { draft, effects: [DraftEffect.Ask()] }
  const rows = R.map(draft.unsent, (side) => firstSent(draft, side))
  const id = draft.lastId + 1
  return {
    draft: {
      ...draft,
      lastId: id,
      flight: O.some({ id, rows }),
      unsent: R.filter(draft.unsent, (side) => O.isSome(matchWithin(draft, side)))
    },
    effects: [
      DraftEffect.Send({
        id,
        delta: deltaOf(changesOf(rows)),
        madeOn: R.map(rows, oldestOf),
        over: R.map(
          R.filter(rows, (side) => !side.live),
          overOf
        )
      })
    ]
  }
}

/**
 * The rows that were out go back under whatever was decided since, with what the server may now hold of each: none of
 * them is live any more.
 */
const backToUnsent = (draft: Draft, rows: Sides, mayHold: (sent: Side) => Side["seen"]): Draft =>
  editing(noneLive({ ...draft, flight: O.none() }), (book) => {
    for (const [rowId, sent] of R.toEntries(rows)) {
      if (O.isSome(latest(book, rowId))) {
        changeLatest(book, rowId, (side) => O.some({ ...side, seen: eachDecision([...side.seen, ...mayHold(sent)]) }))
      } else {
        book.unsent[rowId] = { ...sent, live: false, seen: eachDecision([...sent.seen, ...mayHold(sent)]) }
      }
    }
  })

/** Back, with a fate not known: the server may hold each of them. */
export const landingUnknown: {
  (draft: Draft, rows: Sides): Draft
  (rows: Sides): (draft: Draft) => Draft
} = dual(2, (draft: Draft, rows: Sides): Draft => backToUnsent(draft, rows, (sent) => [sent.decision]))

/** Back, with the server's word that it wrote none of them. */
export const notLanded: {
  (draft: Draft, rows: Sides): Draft
  (rows: Sides): (draft: Draft) => Draft
} = dual(2, (draft: Draft, rows: Sides): Draft => backToUnsent(draft, rows, () => []))

/** The rows out with this id: none where another save or confirm is out, or none is. */
export const outWith: {
  (draft: Draft, id: number): O.Option<Sides>
  (id: number): (draft: Draft) => O.Option<Sides>
} = dual(2, (draft: Draft, id: number): O.Option<Sides> =>
  O.map(
    O.filter(draft.flight, (flight) => flight.id === id),
    (flight) => flight.rows
  )
)

/** An answer nobody waits for any more has come: nothing is remembered of its save. */
export const withoutStray: {
  (draft: Draft, id: number): Draft
  (id: number): (draft: Draft) => Draft
} = dual(2, (draft: Draft, id: number): Draft =>
  R.has(draft.strays, `${id}`) ? { ...draft, strays: R.remove(draft.strays, `${id}`) } : draft
)

/** The save that was out did not get through: its rows wait, and a confirm that waited for it is not made. */
export const failing: {
  (draft: Draft, id: number, said: Said): Stepped
  (id: number, said: Said): (draft: Draft) => Stepped
} = dual(3, (draft: Draft, id: number, said: Said): Stepped =>
  O.match(outWith(draft, id), {
    onNone: () => only(withoutStray(draft, id)),
    onSome: (rows) => ({
      draft: { ...landingUnknown(draft, rows), confirm: "idle" },
      effects: [DraftEffect.Say({ what: said })]
    })
  })
)

/** What a save stored: its rows, without the parts the server did not apply and the rows it did not write. */
const storedOf: {
  (rows: RowChanges, event: Answer): RowChanges
  (event: Answer): (rows: RowChanges) => RowChanges
} = dual(2, (rows: RowChanges, event: Answer): RowChanges => {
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
  readonly side: Side
  readonly sent: Side
  readonly gone: (part: string) => boolean
  readonly judgedAt: number
}): Side => {
  const { gone, judgedAt, sent, side } = input
  const sentParts = partsOf(sent.decision)
  const carried = (part: string): boolean => A.contains(sentParts, part) && dateOf(side, part) === dateOf(sent, part)
  const decision = withParts(side.decision, (part) => !(gone(part) && carried(part)))
  const dated = (part: string) =>
    [part, carried(part) ? Math.max(dateOf(side, part), judgedAt) : dateOf(side, part)] as const
  return { ...side, decision, dates: decision.pipe(partsOf, A.map(dated), R.fromEntries) }
}

/** What an answer said the server holds of these rows, kept over the picture held until one of its revision is read. */
const landing = (draft: Draft, rows: RowChanges, at: number): Draft => ({
  ...noneLive(draft),
  landed: O.some({
    rows: { ...landedRows(draft), ...rows },
    at: Math.max(at, O.match(draft.landed, { onNone: () => 0, onSome: (landed) => landed.at })),
    said: {
      ...O.match(draft.landed, { onNone: () => ({}), onSome: (landed) => landed.said }),
      ...R.map(rows, () => at)
    }
  })
})

type Answer = Data.TaggedEnum.Value<DraftEvent, "SaveAnswered">

/** An answer to a save nobody waits for any more (the draft ended, or was let go, with it out): what it proves. */
export const answeringStray: {
  (draft: Draft, event: Answer): Stepped
  (event: Answer): (draft: Draft) => Stepped
} = dual(2, (draft: Draft, event: Answer): Stepped =>
  O.match(R.get(draft.strays, `${event.id}`), {
    onNone: () => only(draft),
    onSome: (stray) => {
      const rows = changesOf(stray.rows)
      const stored = storedOf(rows, event)
      const also = (side: Side, rowId: string): Side =>
        O.match(R.get(stored, rowId), {
          onNone: () => side,
          onSome: (one) => ({ ...side, seen: eachDecision([...side.seen, one]) })
        })
      const moved: Draft = {
        ...withoutStray(draft, event.id),
        flight: O.map(draft.flight, (flight) => ({ ...flight, rows: R.map(flight.rows, also) })),
        unsent: R.map(draft.unsent, also),
        lines: R.map(draft.lines, (line, rowId) => ({ ...line, sides: A.map(line.sides, (side) => also(side, rowId)) }))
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
          O.exists(R.get(rows, rowId), (sent) => !sameDecision(sent, theirs))
      )
      const sent = (rowId: string): O.Option<RowDecision> => O.flatten(R.get(rows, rowId))
      // What the server holds of each row it names as decided since, at the answer's revision.
      const decided: RowChanges = R.fromEntries(
        A.map(
          A.filter(event.decidedSince, ({ rowId }) => R.has(rows, rowId)),
          ({ rowId, theirs }) => [rowId, theirs] as const
        )
      )
      const next: Draft = !A.isReadonlyArrayNonEmpty(since)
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
                const standing = [...A.fromOption(latest(book, rowId)), ...A.fromOption(R.get(flying(moved), rowId))]
                if (A.some(standing, (side) => side.here)) continue
                O.map(R.get(stray.rows, rowId), (one) => {
                  // As it was sent, on the revisions it was made on (a side is never re-dated). Not written, so it put
                  // nothing there; and what somebody decided since is not seen until the line shows it to her.
                  // Beside a closed tab's decision that stands, it is the older of the two and not this tab's latest:
                  // that one's answer puts it on the line beside this, and neither takes the other's place.
                  const side: Side = {
                    ...one,
                    seen: [],
                    live: false,
                    here: !A.isReadonlyArrayNonEmpty(standing),
                    overtaken: false,
                    refused: O.none()
                  }
                  book.lines[rowId] = { sides: withSides([side], sidesOf(book, rowId)), theirs: O.some(theirs) }
                })
              }
            })
      // What it says the server holds is kept over an older picture until the newer one is read: of the rows it wrote,
      // and of those somebody decided since, so a line it draws still stands over what is known until then.
      return O.isNone(next.held) || event.revision <= heldAt(next)
        ? only(next)
        : { draft: landing(next, { ...stored, ...decided }, event.revision), effects: [DraftEffect.Ask()] }
    }
  })
)

/** The answer to the save that was out: what the server holds of each of its rows now. */
export const answering: {
  (draft: Draft, sent: Sides, event: Answer): Stepped
  (sent: Sides, event: Answer): (draft: Draft) => Stepped
} = dual(3, (draft: Draft, sent: Sides, event: Answer): Stepped => {
  const { changed, notApplied, revision } = event
  const gone = partsNamed(notApplied)
  // A row decided since, unless what the server holds of it is what was sent: a save it took before.
  const decided: RowChanges = R.filter(
    R.fromEntries(A.map(event.decidedSince, ({ rowId, theirs }) => [rowId, theirs] as const)),
    (_theirs, rowId) => R.has(sent, rowId)
  )
  const since = R.filter(
    decided,
    (theirs, rowId) => !O.exists(R.get(sent, rowId), (side) => sameDecision(side.decision, theirs))
  )
  const proved: RowChanges = { ...storedOf(changesOf(sent), event), ...decided }
  // What the person decided of the same rows since they were sent stands over what the server now holds of each.
  const answered = editing({ ...draft, flight: O.none() }, (book) => {
    for (const [rowId, side] of R.toEntries(sent)) {
      if (R.has(since, rowId)) {
        const asks: Side = {
          ...O.match(latest(book, rowId), { onNone: () => side, onSome: identity }),
          overtaken: true,
          live: false
        }
        const others = A.filter(sidesOf(book, rowId), (one) => !ownSide(one))
        delete book.unsent[rowId]
        // What was sent, or decided since it was, can be sent: the same decision a closed tab was refused, taken up
        // while this one was out, does not make it a refused one (as with one that waits, in `lined`). She is asked.
        const isAsks = (one: Side): boolean => one.here === asks.here && sameDecision(one.decision, asks.decision)
        putLine(
          book,
          rowId,
          A.map(withSides([asks], others), (one) => (isAsks(one) ? { ...one, refused: asks.refused } : one))
        )
      } else {
        const saved = O.flatten(R.get(proved, rowId))
        const isGone = gone(rowId)
        changeLatest(book, rowId, (later) => {
          const left = withoutSentParts({ side: later, sent: side, gone: isGone, judgedAt: revision })
          return sameDecision(left.decision, saved) ? O.none() : O.some({ ...left, seen: [saved] })
        })
        // A closed tab's other decision of the row still asks beside it: what the server holds now is this tab's own,
        // and is this tab's side of the line, never said as somebody else's.
        const closedAsks = A.some(
          sidesOf(book, rowId),
          (one) => !one.here && isGood(one) && !sameDecision(one.decision, saved)
        )
        if (O.isNone(latest(book, rowId)) && closedAsks) {
          const own: Side = { ...side, decision: saved, seen: [saved], live: false, overtaken: false, here: true }
          putLine(book, rowId, withSides([own], sidesOf(book, rowId)))
        }
      }
    }
  })
  const moved = O.match(answered.held, {
    // No picture to move on: the rows wait over whatever is read next.
    onNone: (): Stepped => ({ draft: landing(answered, proved, revision), effects: [DraftEffect.Ask()] }),
    onSome: (held): Stepped => {
      // A picture read after the save is already held: the rows are in it.
      if (revision <= held.revision) return only(answered)
      // This save moved the draft, to the next revision after the one held: nobody else saved in between, so the
      // picture moves on by the person's own rows, with no request. A save that changed nothing moved nothing: its
      // revision is somebody else's, and says nothing of what the picture held lacks.
      if (changed && revision === held.revision + 1 && O.isNone(answered.landed)) {
        // A row the server answered with what the picture already holds (decided since, with nothing in it) keeps the
        // picture's own word for it.
        const moves = R.filter(
          proved,
          (change, rowId) => !(R.has(decided, rowId) && sameDecision(change, R.get(held.decisions, rowId)))
        )
        const picture = { revision, decisions: over(held.decisions, moves) }
        return { draft: { ...answered, held: O.some(picture) }, effects: [DraftEffect.Put(picture)] }
      }
      // Somebody else saved in between, or the save changed nothing and the draft is further on than the picture held:
      // that picture is behind. The rows stay on screen over it, and the import is asked again, at once.
      return { draft: landing(answered, proved, revision), effects: [DraftEffect.Ask()] }
    }
  })
  // A SKU the person typed may belong to an item that is already there: ask the server which are, once it has the
  // SKU. What is still on its way or unsent is not asked about yet: the answer would not have it.
  const typed = typedSkus(known(moved.draft))
  const effects: ReadonlyArray<DraftEffect> = [
    ...moved.effects,
    ...(A.isReadonlyArrayNonEmpty(notApplied)
      ? [DraftEffect.Say({ what: Said.AcceptsTakenBack({ accepts: notApplied }) })]
      : none),
    ...(draft.onScreen || R.isEmptyReadonlyRecord(since) ? none : saidOf(linesShown(moved.draft), R.keys(since))),
    ...(typed === draft.typed ? none : [DraftEffect.Ask()])
  ]
  const next = lined({ ...moved.draft, typed })
  if (next.confirm !== "waiting") return then(then({ draft: next, effects }, sending), (after) => only(letGo(after)))
  // The confirm that waited for this save goes now, on the picture the save left, when that picture is the person's
  // own doing: moved on by this save alone, or not moved at all, and no picture later than the save's own came while
  // it waited. Otherwise the import changed in between, and the confirm is held back: read already when the later
  // picture is the one held, and otherwise once the screen holds the picture this save left. A line stops it first.
  const later = O.exists(next.seenWhileWaiting, (seen) => seen > revision)
  const own = O.isNone(next.landed) && !A.isReadonlyArrayNonEmpty(notApplied) && !later
  if (own || !R.isEmptyReadonlyRecord(next.lines)) {
    return then(then({ draft: next, effects }, confirming), (after) =>
      after.confirm === "idle" ? sending(after) : only(after)
    )
  }
  const heldBack = holdingBack(next, { until: revision, accepts: notApplied })
  const read = O.exists(heldBack.heldBack, (why) => why.read)
  return then({ draft: heldBack, effects: read ? effects : [...effects, DraftEffect.Ask()] }, sending)
})

/** Rows not written because they were decided otherwise, said off the review by what their lines can say of them. */
const saidOf = (
  lines: Readonly<Record<string, LineShown>>,
  rows: ReadonlyArray<string>
): ReadonlyArray<DraftEffect> => {
  const saidSince = (rowId: string): boolean => O.exists(R.get(lines, rowId), (line) => line.since)
  const since = A.filter(rows, saidSince)
  const saved = A.filter(rows, (rowId) => !saidSince(rowId))
  return [
    ...(A.isReadonlyArrayNonEmpty(since) ? [DraftEffect.Say({ what: Said.DecidedSince({ rows: since }) })] : none),
    ...(A.isReadonlyArrayNonEmpty(saved) ? [DraftEffect.Say({ what: Said.SavedOtherwise({ rows: saved }) })] : none)
  ]
}
