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

import { noIntents } from "./Draft.data.ts"
import {
  eachDecision,
  flying,
  heldAt,
  known,
  landedRows,
  only,
  over,
  sameDecision,
  thenStep,
  typedSkus
} from "./Draft.rules.ts"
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
import { ConfirmPhase } from "./values/ConfirmPhase.value.ts"
import { Intent } from "./values/Intent.value.ts"
import { Line } from "./values/Line.value.ts"
import { Message } from "./values/Message.value.ts"
import { Picture } from "./values/Picture.value.ts"
import { Said } from "./values/Said.value.ts"
import type { Sides } from "./values/Side.value.ts"
import { Side } from "./values/Side.value.ts"
import type { RowChanges, RowDecision } from "./values/State.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"

// -- Saves -----------------------------------------------------------------------------------------------------------

/**
 * The save that was out did not get through: its rows wait, and a confirm that waited for it is not made.
 *
 * @category combinators
 */
export const failing: {
  /**
   * Data-first. Releasing the failed request for a later retry.
   *
   * **Example** (Releasing the failed request for a later retry)
   *
   * ```ts
   * import { failing } from "@inventory/catalog-web/Draft/DraftSaves.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Flight } from "@inventory/catalog-web/Draft/values/Flight.value"
   * import { Said } from "@inventory/catalog-web/Draft/values/Said.value"
   * import * as O from "effect/Option"
   *
   * const draft = State.make({ flight: O.some(Flight.make({ id: 6, rows: {} })) })
   * const reason = Said.cases.NotSaved.make({})
   *
   * O.isNone(failing(draft, 6, reason).state.flight) // => true
   * ```
   */
  (draft: State, id: number, said: Said): Stepped
  /**
   * Data-last. Keeping the active request when an older save fails.
   *
   * **Example** (Keeping the active request when an older save fails)
   *
   * ```ts
   * import { failing } from "@inventory/catalog-web/Draft/DraftSaves.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Flight } from "@inventory/catalog-web/Draft/values/Flight.value"
   * import { Said } from "@inventory/catalog-web/Draft/values/Said.value"
   * import * as O from "effect/Option"
   *
   * const draft = State.make({ flight: O.some(Flight.make({ id: 6, rows: {} })) })
   * const reason = Said.cases.NotSaved.make({})
   *
   * O.map(failing(5, reason)(draft).state.flight, (request) => request.id) // => O.some(6)
   * ```
   */
  (id: number, said: Said): (draft: State) => Stepped
} = dual(3, (draft: State, id: number, said: Said): Stepped =>
  O.match(outWith(draft, id), {
    onNone: () => only(withoutStray(draft, id)),
    onSome: (rows) =>
      Stepped.make({
        state: { ...landingUnknown(draft, rows), confirm: ConfirmPhase.Enum.Idle },
        intents: [Intent.cases.Say.make({ what: said })]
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
 *
 * @category combinators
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
  return Side.make({ ...side, decision, dates: decision.pipe(partsOf, A.map(dated), R.fromEntries) })
}

/** What an answer said the server holds of these rows, kept over the picture held until one of its revision is read. */
const landing: {
  (rows: RowChanges, at: number): (draft: State) => State
  (draft: State, rows: RowChanges, at: number): State
} = dual(3, (draft: State, rows: RowChanges, at: number): State => ({
  ...noneLive(draft),
  landed: O.some({
    rows: { ...landedRows(draft), ...rows },
    at: Math.max(at, O.match(draft.landed, { onNone: () => 0, onSome: (landed) => landed.at })),
    said: {
      ...O.match(draft.landed, { onNone: () => ({}), onSome: (landed) => landed.said }),
      ...R.map(rows, () => at)
    }
  })
}))

type Answer = Message.SaveAnswered

/**
 * An answer to a save nobody waits for any more (the draft ended, or was let go, with it out): what it proves.
 *
 * @category combinators
 */
export const answeringStray: {
  /**
   * Data-first. Clearing the stray after its own reply.
   *
   * **Example** (Clearing the stray after its own reply)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { answeringStray } from "@inventory/catalog-web/Draft/DraftSaves.rules"
   * import { Stray } from "@inventory/catalog-web/Draft/values/Stray.value"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Message } from "@inventory/catalog-web/Draft/values/Message.value"
   *
   * const reply = Message.cases.SaveAnswered.make({ id: 3, revision: 5, changed: true, notApplied: [], decidedSince: [] })
   * const draft = State.make({ strays: { "3": Stray.make({ rows: {} }) } })
   *
   * R.keys(answeringStray(draft, reply).state.strays) // => []
   * ```
   */
  (draft: State, event: Answer): Stepped
  /**
   * Data-last. Keeping the outstanding stray for a different reply.
   *
   * **Example** (Keeping the outstanding stray for a different reply)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { answeringStray } from "@inventory/catalog-web/Draft/DraftSaves.rules"
   * import { Stray } from "@inventory/catalog-web/Draft/values/Stray.value"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Message } from "@inventory/catalog-web/Draft/values/Message.value"
   *
   * const reply = Message.cases.SaveAnswered.make({ id: 3, revision: 5, changed: true, notApplied: [], decidedSince: [] })
   * const draft = State.make({ strays: { "3": Stray.make({ rows: {} }) } })
   *
   * const other = Message.cases.SaveAnswered.make({ ...reply, id: 9 })
   * R.keys(answeringStray(other)(draft).state.strays) // => ["3"]
   * ```
   */
  (event: Answer): (draft: State) => Stepped
} = dual(2, (draft: State, event: Answer): Stepped =>
  O.match(R.get(draft.strays, `${event.id}`), {
    onNone: () => only(draft),
    onSome: (stray) => {
      const rows = changesOf(stray.rows)
      const stored = storedOf(rows, event)
      const also: {
        (rowId: string): (side: Side) => Side
        (side: Side, rowId: string): Side
      } = dual(2, (side: Side, rowId: string): Side =>
        O.match(R.get(stored, rowId), {
          onNone: () => side,
          onSome: (one) => Side.make({ ...side, seen: eachDecision([...side.seen, one]) })
        })
      )
      const moved: State = {
        ...withoutStray(draft, event.id),
        flight: O.map(draft.flight, (flight) => ({ ...flight, rows: R.map(flight.rows, also) })),
        unsent: R.map(draft.unsent, also),
        lines: R.map(draft.lines, (line, rowId) =>
          Line.make({ ...line, sides: A.map(line.sides, (side) => also(side, rowId)) })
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
      const next: State = !A.isReadonlyArrayNonEmpty(since)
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
                  const side = Side.make({
                    ...one,
                    seen: [],
                    live: false,
                    here: !A.isReadonlyArrayNonEmpty(standing),
                    overtaken: false,
                    refused: O.none()
                  })
                  book.lines[rowId] = Line.make({
                    sides: withSides([side], sidesOf(book, rowId)),
                    theirs: O.some(theirs)
                  })
                })
              }
            })
      // What it says the server holds is kept over an older picture until the newer one is read: of the rows it wrote,
      // and of those somebody decided since, so a line it draws still stands over what is known until then.
      return O.isNone(next.held) || event.revision <= heldAt(next)
        ? only(next)
        : Stepped.make({
            state: landing(next, { ...stored, ...decided }, event.revision),
            intents: [Intent.cases.Ask.make({})]
          })
    }
  })
)

/**
 * The answer to the save that was out: what the server holds of each of its rows now.
 *
 * @category combinators
 */
export const answering: {
  /**
   * Data-first. Recording the reply revision before the first picture arrives.
   *
   * **Example** (Recording the reply revision before the first picture arrives)
   *
   * ```ts
   * import { answering } from "@inventory/catalog-web/Draft/DraftSaves.rules"
   * import * as O from "effect/Option"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Message } from "@inventory/catalog-web/Draft/values/Message.value"
   *
   * const reply = Message.cases.SaveAnswered.make({ id: 3, revision: 5, changed: true, notApplied: [], decidedSince: [] })
   *
   * O.map(answering(State.make({}), {}, reply).state.landed, (landed) => landed.at) // => O.some(5)
   * ```
   */
  (draft: State, sent: Sides, event: Answer): Stepped
  /**
   * Data-last. Requesting a picture to accompany the acknowledged save.
   *
   * **Example** (Requesting a picture to accompany the acknowledged save)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { answering } from "@inventory/catalog-web/Draft/DraftSaves.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Message } from "@inventory/catalog-web/Draft/values/Message.value"
   *
   * const reply = Message.cases.SaveAnswered.make({ id: 3, revision: 5, changed: true, notApplied: [], decidedSince: [] })
   *
   * A.some(answering({}, reply)(State.make({})).intents, (intent) => intent._tag === "Ask") // => true
   * ```
   */
  (sent: Sides, event: Answer): (draft: State) => Stepped
} = dual(3, (draft: State, sent: Sides, event: Answer): Stepped => {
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
  const answered = editing(State.make({ ...draft, flight: O.none() }), (book) => {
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
          A.map(withSides([asks], others), (one) => (isAsks(one) ? Side.make({ ...one, refused: asks.refused }) : one))
        )
      } else {
        const saved = O.flatten(R.get(proved, rowId))
        const isGone = gone(rowId)
        changeLatest(book, rowId, (later) => {
          const left = withoutSentParts({ side: later, sent: side, gone: isGone, judgedAt: revision })
          return sameDecision(left.decision, saved) ? O.none() : O.some(Side.make({ ...left, seen: [saved] }))
        })
        // A closed tab's other decision of the row still asks beside it: what the server holds now is this tab's own,
        // and is this tab's side of the line, never said as somebody else's.
        const closedAsks = A.some(
          sidesOf(book, rowId),
          (one) => !one.here && Side.isGood(one) && !sameDecision(one.decision, saved)
        )
        if (O.isNone(latest(book, rowId)) && closedAsks) {
          const own: Side = Side.make({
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
    onNone: (): Stepped =>
      Stepped.make({ state: landing(answered, proved, revision), intents: [Intent.cases.Ask.make({})] }),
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
        const picture = Picture.make({ revision, decisions: over(held.decisions, moves) })
        return Stepped.make({
          state: { ...answered, held: O.some(picture) },
          intents: [Intent.cases.Put.make(picture)]
        })
      }
      // Somebody else saved in between, or the save changed nothing and the draft is further on than the picture held:
      // that picture is behind. The rows stay on screen over it, and the import is asked again, at once.
      return Stepped.make({ state: landing(answered, proved, revision), intents: [Intent.cases.Ask.make({})] })
    }
  })
  // A SKU the person typed may belong to an item that is already there: ask the server which are, once it has the
  // SKU. What is still on its way or unsent is not asked about yet: the answer would not have it.
  const typed = typedSkus(known(moved.state))
  const effects: ReadonlyArray<Intent> = [
    ...moved.intents,
    ...(A.isReadonlyArrayNonEmpty(notApplied)
      ? [
          Intent.cases.Say.make({
            what: Said.cases.AcceptsTakenBack.make({ accepts: notApplied })
          })
        ]
      : noIntents),
    ...(draft.onScreen || R.isEmptyReadonlyRecord(since) ? noIntents : saidOf(linesShown(moved.state), R.keys(since))),
    ...(typed === draft.typed ? noIntents : [Intent.cases.Ask.make({})])
  ]
  const next = lined({ ...moved.state, typed })
  if (next.confirm !== ConfirmPhase.Enum.Waiting)
    return thenStep(thenStep(Stepped.make({ state: next, intents: effects }), sending), (after) => only(letGo(after)))
  // The confirm that waited for this save goes now, on the picture the save left, when that picture is the person's
  // own doing: moved on by this save alone, or not moved at all, and no picture later than the save's own came while
  // it waited. Otherwise the import changed in between, and the confirm is held back: read already when the later
  // picture is the one held, and otherwise once the screen holds the picture this save left. A line stops it first.
  const later = O.exists(next.seenWhileWaiting, (seen) => seen > revision)
  const own = O.isNone(next.landed) && !A.isReadonlyArrayNonEmpty(notApplied) && !later
  if (own || !R.isEmptyReadonlyRecord(next.lines)) {
    return thenStep(thenStep(Stepped.make({ state: next, intents: effects }), confirming), (after) =>
      after.confirm === ConfirmPhase.Enum.Idle ? sending(after) : only(after)
    )
  }
  const heldBack = holdingBack(next, { until: revision, accepts: notApplied, said: O.none() })
  const read = O.exists(heldBack.heldBack, (why) => why.read)
  return thenStep(
    Stepped.make({ state: heldBack, intents: read ? effects : [...effects, Intent.cases.Ask.make({})] }),
    sending
  )
})

/** Rows not written because they were decided otherwise, said off the review by what their lines can say of them. */
const saidOf: {
  (rows: ReadonlyArray<string>): (lines: Readonly<Record<string, LineShown>>) => ReadonlyArray<Intent>
  (lines: Readonly<Record<string, LineShown>>, rows: ReadonlyArray<string>): ReadonlyArray<Intent>
} = dual(2, (lines: Readonly<Record<string, LineShown>>, rows: ReadonlyArray<string>): ReadonlyArray<Intent> => {
  const saidSince = (rowId: string): boolean => O.exists(R.get(lines, rowId), (line) => line.since)
  const since = A.filter(rows, saidSince)
  const saved = A.filter(rows, (rowId) => !saidSince(rowId))
  return [
    ...(A.isReadonlyArrayNonEmpty(since)
      ? [Intent.cases.Say.make({ what: Said.cases.DecidedSince.make({ rows: since }) })]
      : noIntents),
    ...(A.isReadonlyArrayNonEmpty(saved)
      ? [Intent.cases.Say.make({ what: Said.cases.SavedOtherwise.make({ rows: saved }) })]
      : noIntents)
  ]
})
