/**
 * The review's draft for one import, as one pure transition. It says what to send and what to ask; it sends and asks
 * nothing itself, so every ordering of what can happen is tested without a server. The model it is built on:
 *
 * 1. What is sent is what the person did. A save and a confirm carry the rows the person changed here and nothing else;
 *    the server's picture is something the screen follows, never the base a difference is worked out from. A confirm
 *    names the revision of the picture the screen holds, and is refused when the draft is at another.
 * 2. The server decides whether a row that waited may be written. A row that waited (its save failed, it was kept
 *    across a reload, a closed tab kept it, the person picked it on a line, somebody saved since it was pressed) goes
 *    with `over`: the decisions this tab knows the server may hold of it. The server writes it only while it holds one
 *    of them, and names it decided since otherwise. So nothing is asked before a row goes, and no picture is judged
 *    first. A press that never waited goes without `over`: the last one stands.
 * 3. What the server may hold of a row (`Side.seen`) is what it was known to hold when the person began deciding it,
 *    then each decision of hers that was sent and whose fate is not known. An answer trims that to what it stored.
 * 4. An answer belongs to its save or confirm by the id it was sent with. One of another id settles nothing here; what
 *    it proves of the server is still used.
 * 5. A decision of the person's is on the server, waiting (`unsent`, or on its way in `flight`), a side of its row's
 *    line, or named. A row has a line while more than one answer of it is alive (this tab's, each closed tab's, and
 *    what the server holds when that is none of them) or the server refused one. Every line comes from one rule
 *    (`lined`), run after everything that happens: a side the server comes to hold goes, what somebody decided since is
 *    said as theirs, and a line with nothing left to ask goes, its one decision waiting again.
 * 6. A column matched again takes back what was decided before it, and the server judges that by the one revision a row
 *    names. Each part of a decision keeps the revision it was made on; a row with parts from before and after a match is
 *    sent as its older parts first, so the server judges them on their own revision, and whole once that is answered.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import { dual, identity } from "effect/Function"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as R from "effect/Record"
import {
  DecisionDelta,
  RowDecision as DecisionValue,
  decisionFromFlags,
  StaleAccept
} from "@inventory/catalog-contract/Import/Decision.payload"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/Decision.payload"
import {
  changesOf,
  flying,
  heldAt,
  heldDecisions,
  isGood,
  landedRows,
  noRows,
  noSides,
  ownEarlier,
  rowSaidAt,
  shownSide
} from "./internal/draftHolds.ts"
import { lined } from "./internal/draftLines.ts"
import { eachNamed, naming } from "./internal/draftNaming.ts"
import type { OfRow } from "./internal/draftNaming.ts"
import { landingUnknown, outWith, withoutStray } from "./internal/draftSaves.ts"
import { reached } from "./internal/draftConfirm.ts"
import { closing } from "./internal/draftPictures.ts"
import { transition } from "./internal/draftEvents.ts"

/** One row's decision, as the server keeps it. */
export type RowDecision = SavedDecisions[string]

/** What the person changed, row by row: a decision to save, or none where the row's decision was taken back. */
export type RowChanges = Readonly<Record<string, O.Option<RowDecision>>>

/** Several decisions of each row. */
export type Several = Readonly<Record<string, ReadonlyArray<O.Option<RowDecision>>>>

/** The server's decisions as one read or one answered save said them, with the draft's revision they belong to. */
export interface Picture {
  readonly revision: number
  readonly decisions: SavedDecisions
}

/**
 * A decision the server did not apply: a column it rests on was matched again after it was made. `kind` says which
 * part of the row's decision it was (an accept when not said); `field` the field whose column was matched again.
 */
export type { StaleAccept } from "@inventory/catalog-contract/Import/Decision.payload"

/** A row of a save the server did not write: it waited, and what the server holds of it now is none of its `over`. */
export interface DecidedSince {
  readonly rowId: string
  readonly theirs: O.Option<RowDecision>
}

/** For each of the person's rows, the revision of the picture its decision was made on, as a save names it. */
export type MadeOn = Readonly<Record<string, number>>

/** One decision of one row, the person's, that the server is not known to have. */
export class Side extends S.Opaque<Side, { readonly brand: unique symbol }>()(
  S.Struct({
    decision: S.Option(DecisionValue).annotateKey({ description: "The person's decision, or its take-back" }),
    madeOn: S.Int.annotateKey({ description: "The draft revision this decision was made on" }),
    dates: S.Record(S.String, S.Int).pipe(
      S.annotateKey({ description: "Parts made on other revisions" }),
      S.withConstructorDefault(Effect.succeed({}))
    ),
    seen: DecisionValue.pipe(
      S.Option,
      S.Array,
      S.annotateKey({ description: "What the server may hold; older unknown sides allow no decision" }),
      S.withConstructorDefault(Effect.succeed([O.none()]))
    ),
    live: S.Boolean.pipe(
      S.annotateKey({ description: "Pressed on the picture now shown, without waiting" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    here: S.Boolean.annotateKey({ description: "Decided in this tab" }),
    overtaken: S.Boolean.annotateKey({ description: "Somebody decided the row since" }),
    refused: S.Option(S.String).annotateKey({ description: "The server's refusal sentence" })
  }).annotate({ description: "One decision of the person's that the server is not known to hold" })
) {}
export declare namespace Side {
  export interface Encoded {
    readonly decision: O.Option<DecisionValue.Encoded>
    readonly madeOn: number
    readonly dates: Readonly<Record<string, number>>
    readonly seen: ReadonlyArray<O.Option<DecisionValue.Encoded>>
    readonly live: boolean
    readonly here: boolean
    readonly overtaken: boolean
    readonly refused: O.Option<string>
  }
}

/** The person's decisions, one a row. */
export type Sides = Readonly<Record<string, Side>>

/**
 * One row's line above the review: the person's decisions of it that are alive, each once, and what the server holds
 * of it when that is none of them and somebody decided it since (`theirs`).
 */
export interface Line {
  readonly sides: ReadonlyArray<Side>
  readonly theirs: O.Option<O.Option<RowDecision>>
}

/** The lines above the review, by row. */
export type Lines = Readonly<Record<string, Line>>

/** Which answer of a row's line the person picked: what the server holds, or one of the sides, named by its decision. */
export type Keep = Data.TaggedEnum<{
  readonly Theirs: {}
  readonly Side: { readonly decision: O.Option<RowDecision> }
}>
export const Keep = Data.taggedEnum<Keep>()

/** One pick on one row's line. */
export interface LinePick {
  readonly rowId: string
  readonly keep: Keep
}

/**
 * Decisions of the person's to be named, row by row: one of each row, beside it whatever else of the same row was alive
 * (a closed tab's beside this tab's), each once; and, for a row decided since, what the import holds of it.
 */
export class Named extends S.Opaque<Named, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.Record(S.String, DecisionValue.pipe(S.Option)).annotateKey({
      description: "The person's decision of every named row"
    }),
    beside: S.Record(S.String, DecisionValue.pipe(S.Option, S.Array)).pipe(
      S.annotateKey({ description: "Other decisions of the same rows; none before other sides were kept" }),
      S.withConstructorDefault(Effect.succeed({}))
    ),
    theirs: S.Record(S.String, DecisionValue.pipe(S.Option)).pipe(
      S.annotateKey({ description: "Decisions held by the import; none before that comparison was kept" }),
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).annotate({ description: "The person's decisions to name, with other sides and the decisions held by the import" })
) {}
export declare namespace Named {
  export interface Encoded {
    readonly rows: Readonly<Record<string, O.Option<DecisionValue.Encoded>>>
    readonly beside: Readonly<Record<string, ReadonlyArray<O.Option<DecisionValue.Encoded>>>>
    readonly theirs: Readonly<Record<string, O.Option<DecisionValue.Encoded>>>
  }
}

/**
 * The person's decisions the server has not taken, as this browser keeps them between visits: after a reload they come
 * back as they were. `confirms`: how many confirms the import had in the picture they were decided over, none when that
 * is not known. `leftOver`: decisions left over by an import that was closed, kept only until the result has named them.
 */
export interface Waiting {
  readonly rows: Sides
  readonly lines: Lines
  readonly confirms: O.Option<number>
  readonly leftOver: O.Option<Named>
}

/** A save or a confirm that is out: the id it was sent with, and the rows it carries. */
export interface Flight {
  readonly id: number
  readonly rows: Sides
}

/**
 * A save nobody waits for any more: the rows it carried as they were sent (each on the revision it was made on), and
 * the rows of it nothing else accounts for. The draft that closed with it out named every row of it but those the
 * closed picture held as sent (`owed`, with that picture's revision `closedAt`); a row she decides again since is
 * accounted for by that decision. Its answer accounts for an owed row only: a decision is named or on a line once.
 */
export interface Stray {
  readonly rows: Sides
  readonly owed: ReadonlyArray<string>
  readonly closedAt: number
}

/**
 * Why the last confirm was not made, as the screen says it: nothing was imported, and the newer picture is being
 * read (`read` false: the button waits for it) or has been read, with how many rows it decides otherwise (`apart`; a
 * match changes no row) and the accepts the server took back because their column was matched again.
 */
export class HeldBack extends S.Opaque<HeldBack, { readonly brand: unique symbol }>()(
  S.Struct({
    read: S.Boolean.pipe(
      S.annotateKey({ description: "The newer picture has been read" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    apart: S.Int.pipe(
      S.annotateKey({ description: "Rows decided otherwise since the press" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    accepts: S.Array(StaleAccept).pipe(
      S.annotateKey({ description: "Decisions refused because columns moved" }),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).annotate({ description: "A confirm held until its newer picture has been read" })
) {}
export declare namespace HeldBack {
  export interface Encoded {
    readonly read: boolean
    readonly apart: number
    readonly accepts: ReadonlyArray<StaleAccept.Encoded>
  }
}

/**
 * One import's draft on this screen. What the screen shows is `held`, with the person's own changes over it in the
 * order they were made: `landed` (saved, but not yet in a picture the screen has read), `flight` and `unsent`; and this
 * tab's side of a line, where it stands over what the server holds.
 */
export interface Draft {
  /** The server's picture the screen follows: none until the import is first seen. */
  readonly held: O.Option<Picture>
  /**
   * What an answer said the server holds of some rows at `at`, kept over `held` until a picture of that revision or
   * later is read: somebody else saved in between, so `held` is behind and cannot be moved on by guessing.
   */
  readonly landed: O.Option<{
    readonly rows: RowChanges
    readonly at: number
    /**
     * The revision each row was said at. A row an earlier answer said is known as of that answer, not a later one's: a
     * match may have come between the two, and a decision made after it is not judged against the older word.
     */
    readonly said: Readonly<Record<string, number>>
  }>
  /** The save or the confirm that is out. One at a time: the next waits and then carries whatever changed since. */
  readonly flight: O.Option<Flight>
  /** The id of the last save or confirm sent: never used twice in a page, whatever ended or was let go since. */
  readonly lastId: number
  /** The saves sent and no longer waited for (the import was closed, or the draft let go): what each carried, by id. */
  readonly strays: Readonly<Record<string, Stray>>
  readonly unsent: Sides
  /** The lines above the review: a row is never in `unsent` while its line has a decision that can be sent. */
  readonly lines: Lines
  /** The revisions at which the pictures seen say a column was matched. */
  readonly matches: ReadonlyArray<number>
  /** What each match took back, as the last picture says it: the revision it wrote, and the rows it names. */
  readonly takenBack: ReadonlyArray<TakenBackAt>
  /**
   * A confirm was refused or lost without the server saying the draft had moved: nothing is sent until a picture
   * says whether the import can still be decided (a closed one names the rows; an open one has them sent).
   */
  readonly waitsForPicture: boolean
  /**
   * How many confirms the import had in the last picture seen (or, for rows kept from before a reload, the picture
   * they were decided over): none until known. More in a later picture means the import was confirmed since, and
   * opened again if it is open: rows still waiting from before that were never part of it.
   */
  readonly confirms: O.Option<number>
  /**
   * A picture that arrived while the confirm waited for the person's save, and changed nothing the screen shows: its
   * revision, so the save's answer can tell whether it was this save's own picture or a later one.
   */
  readonly seenWhileWaiting: O.Option<number>
  /** Goes up when the region must start again: the decisions under it changed, and not by the person's own hand. */
  readonly epoch: number
  /** A match made on this screen is on its way: the new view it brings is not announced as someone else's. */
  readonly matching: boolean
  /** The SKUs the person typed, as the server was last asked about them (`typedSkus`). */
  readonly typed: string
  /** The Review step is drawn. A draft nobody looks at is kept only while it holds something the server has not. */
  readonly onScreen: boolean
  /**
   * Where the person's confirm is: not pressed; `waiting` for their save that is out to be answered; or `out`, sent
   * with the rows in `flight`. While it waits, a picture that arrives from anywhere but that save holds it back.
   */
  readonly confirm: "idle" | "waiting" | "out"
  /**
   * The last confirm was not made because the import had changed since the picture it was pressed on: said on the
   * screen until the person confirms again (`HeldBack`).
   */
  readonly heldBack: O.Option<HeldBack>
  /** How many presses of the confirm the lines above the review have stopped: 0 once no line is left. */
  readonly stopped: number
  /**
   * What the screen showed when the person pressed the confirm: a held-back confirm counts the rows decided otherwise
   * since against it, not picture by picture (a row changed and changed back is not decided otherwise).
   */
  readonly pressedOn: SavedDecisions
  /**
   * The revision a held-back confirm's newer picture must reach: once the screen holds it, the line says it was read
   * and the button is free. The server's own word sets it (the revision it moved to, or the one the confirm named).
   */
  readonly heldUntil: number
  /** The revision the confirm that is out (or was last sent) named. */
  readonly confirmOn: number
  /** The person's decisions an import that was closed never took: kept until the result has named them, never sent. */
  readonly leftOver: O.Option<Named>
  /**
   * A picture said the import was closed while this screen's own confirm was out: if that confirm turns out not to
   * be the one that closed it, the draft ends on this picture.
   */
  readonly closedSeen: O.Option<Picture>
  /** The draft ended because the import can no longer be decided: what is in `leftOver` waits to be named. */
  readonly ended: boolean
  /**
   * The decisions of the picture the draft ended on: rows taken up later from a tab that is gone are named as left
   * over unless that picture already holds them.
   */
  readonly endedOn: SavedDecisions
  /**
   * The person's decisions alive when the draft ended that the picture it ended on already said, so none was named. If
   * the import is opened again and says otherwise of one, it is named then (`arriving`), as it would have been had that
   * picture never come: a closed picture that arrives late must not let go a decision the reopened import lacks.
   */
  readonly saidByClose: O.Option<Named>
  /**
   * Decisions of a row this tab or a closed tab of the person's sent, whose fate is not known, kept from a line she
   * let go (a refused decision dismissed, what is saved kept): the next decision of the row stands over them too, so
   * what the server holds of them is never said as somebody else's.
   */
  readonly sentBefore: Readonly<Record<string, ReadonlyArray<O.Option<RowDecision>>>>
}

/** A draft of an import nobody has opened: nothing held, nothing of the person's. */
export const emptyDraft: Draft = {
  held: O.none(),
  landed: O.none(),
  flight: O.none(),
  lastId: 0,
  strays: {},
  unsent: {},
  lines: {},
  matches: [],
  takenBack: [],
  waitsForPicture: false,
  confirms: O.none(),
  seenWhileWaiting: O.none(),
  epoch: 0,
  matching: false,
  typed: "",
  onScreen: false,
  confirm: "idle",
  heldBack: O.none(),
  stopped: 0,
  pressedOn: {},
  heldUntil: 0,
  confirmOn: 0,
  leftOver: O.none(),
  closedSeen: O.none(),
  ended: false,
  endedOn: {},
  saidByClose: O.none(),
  sentBefore: {}
}

/** Everything that can happen to a draft. */
export type DraftEvent = Data.TaggedEnum<{
  /**
   * A step of the import that follows its draft is drawn, the first time or again. `kept`: what this browser kept from
   * before a reload, read when the step is drawn.
   */
  readonly Opened: { readonly kept: O.Option<Waiting> }
  /** The Review step left the screen. */
  readonly Left: {}
  /**
   * What a tab of the person's that is gone (closed or crashed) kept for this import, taken up by this tab; or, with
   * `here`, what this tab itself kept, read after its step had opened.
   */
  readonly TakenUp: { readonly kept: Waiting; readonly here: boolean }
  /** The person changed these rows. */
  readonly Decided: { readonly changes: RowChanges }
  /**
   * The server answered the save of this id: the draft is at `revision`, and `changed` says whether this save is
   * what moved it there. When it changed nothing (the server already held every row as sent), `revision` is not the
   * person's own next one: it is wherever the draft had got to, with whatever others decided on the way.
   */
  readonly SaveAnswered: {
    readonly id: number
    readonly revision: number
    readonly changed: boolean
    /** Parts of decisions in the save that the server did not apply. The rest of each row's decision is saved. */
    readonly notApplied: ReadonlyArray<StaleAccept>
    /** Rows that waited and were not written: decided otherwise since. */
    readonly decidedSince: ReadonlyArray<DecidedSince>
  }
  /** The save did not get through (the network, a server error): the rows are not lost, and wait. */
  readonly SaveFailed: { readonly id: number }
  /**
   * The save was not taken because nobody is signed in: not a refusal. The rows wait, kept in this browser, and are
   * sent after the person signs in again.
   */
  readonly SaveSignedOut: { readonly id: number }
  /** The person pressed "Save again". */
  readonly SaveAgain: {}
  /**
   * The server refused the rows (the import was confirmed or removed meanwhile, the role was taken away), with its
   * sentence for the person.
   */
  readonly SaveRefused: { readonly id: number; readonly reason: string }
  /** The person settled lines: which answer of each row stands. A refused decision is never sent by it. */
  readonly Settled: { readonly picks: ReadonlyArray<LinePick> }
  /**
   * A picture of the import arrived: a read, a match's answer, a card's Continue. `open`: whether the import can
   * still be decided; a picture of one that cannot ends the draft.
   */
  readonly ViewArrived: Picture & {
    readonly open: boolean
    /** How many times the import has been confirmed, taken back ones included: the view's history counts them. */
    readonly confirms: number
    /** True for the view the tab holds, given while it is asked anew: it is not that request's answer. */
    readonly waiting: boolean
    /** The revisions fields' columns were matched on, as the view's choices say. */
    readonly matches: ReadonlyArray<number>
    /**
     * What each match took back (`ImportView.takenBack`): the revision it wrote and the rows it names. A change to
     * one of those rows that lands with that revision is named as taken back, not as a change on another screen; any
     * other change in the same jump still is.
     */
    readonly takenBack: ReadonlyArray<TakenBackAt>
  }
  readonly MatchStarted: {}
  readonly MatchEnded: {}
  /** The person pressed the confirm button. */
  readonly ConfirmPressed: {}
  /**
   * The server made the confirm, and answered with the import as it now is: closed, with these decisions. Rows the
   * person decided while it was out were not part of it.
   */
  readonly ConfirmDone: Picture & { readonly id: number }
  /** The server refused the confirm and wrote nothing: the draft is at another revision than the one it named. */
  readonly ConfirmMoved: { readonly id: number }
  /**
   * The confirm did not get through, or was refused for another reason (the import is closed): what was written is
   * not known until the import is read again.
   */
  readonly ConfirmFailed: { readonly id: number }
  /** The server refused the confirm and wrote nothing: it carried accepts made before their column was matched again. */
  readonly ConfirmStale: { readonly id: number; readonly accepts: ReadonlyArray<StaleAccept> }
  /** The result screen has shown the rows that were left over. */
  readonly LeftOverNamed: {}
}>
export const DraftEvent = Data.taggedEnum<DraftEvent>()

/** One match's take-back as the draft reads it: the revision the match wrote, and the rows it names. */
export interface TakenBackAt {
  readonly revision: number
  readonly rows: ReadonlyArray<string>
}

/** What the person is told, in the machine's own terms: said only when the thing it is about was really out. */
export type Said = Data.TaggedEnum<{
  /** A save did not get through: the rows are on the screen, not saved yet, and wait to be sent again. */
  readonly NotSaved: {}
  /** A save was not taken because nobody is signed in: the rows wait, and are sent after sign-in. */
  readonly SignedOut: {}
  /** The server refused a save: the rows it carried are on lines above the review, with `reason`. */
  readonly Refused: { readonly reason: string }
  /** Decisions were not applied (a column they rest on was matched again): each row shows what it now reads. */
  readonly AcceptsTakenBack: { readonly accepts: ReadonlyArray<StaleAccept> }
  /** Rows sent while the review is not on screen were decided otherwise since: they are on lines there. */
  readonly DecidedSince: { readonly rows: ReadonlyArray<string> }
  /**
   * Rows sent while the review is not on screen were not written, and what the server holds of each is, as far as this
   * tab can tell, an earlier decision of the person's or what a match left of one: they are on lines there, which say
   * what is saved and not who saved it.
   */
  readonly SavedOtherwise: { readonly rows: ReadonlyArray<string> }
  /**
   * The person's decisions outlived a confirm of the import (it was confirmed, and opened again, before they were
   * sent): they were not part of it and are not sent into it.
   */
  readonly Outlived: Named
}>
export const Said = Data.taggedEnum<Said>()

/** What the transition asks of whoever runs it. */
export type DraftEffect = Data.TaggedEnum<{
  /**
   * Send these rows to the server, each made on the revision `madeOn` names and, where it waited, to be written over
   * what `over` names only; say how it went with `SaveAnswered`, `SaveFailed`, `SaveSignedOut` or `SaveRefused`, and
   * this id.
   */
  readonly Send: { readonly id: number; readonly delta: DecisionDelta; readonly madeOn: MadeOn; readonly over: Several }
  /** Tell the person. */
  readonly Say: { readonly what: Said }
  /** Ask the server for the import again. */
  readonly Ask: {}
  /** The person's own save moved the draft on by one: put that into the view held, with no request. */
  readonly Put: Picture
  /** The decisions under the region changed: draw it again from what is shown now. `announce`: say it was elsewhere. */
  readonly Restart: { readonly announce: boolean }
  /**
   * Confirm the import as the screen shows it: the picture of `revision`, with the person's rows the server has not
   * been sent. Sent once; say how it went with `ConfirmDone`, `ConfirmMoved`, `ConfirmStale` or `ConfirmFailed`, and
   * this id.
   */
  readonly Confirm: {
    readonly id: number
    readonly revision: number
    readonly madeOn: MadeOn
    readonly delta: DecisionDelta
  }
}>
export const DraftEffect = Data.taggedEnum<DraftEffect>()

/** A transition's answer: the draft after it, and what to do. */
export interface Stepped {
  readonly draft: Draft
  readonly effects: ReadonlyArray<DraftEffect>
}

export const none: ReadonlyArray<DraftEffect> = []

/** A draft with nothing to do about it. */
export const only = (draft: Draft): Stepped => ({ draft, effects: none })

/** Two answers in a row: what the first did, then what the second does to its draft. */
const then: {
  (first: Stepped, next: (draft: Draft) => Stepped): Stepped
  (next: (draft: Draft) => Stepped): (first: Stepped) => Stepped
} = dual(2, (first: Stepped, next: (draft: Draft) => Stepped): Stepped => {
  const second = next(first.draft)
  return { draft: second.draft, effects: [...first.effects, ...second.effects] }
})

// Under another name: a module that exports `then` is taken for a promise by whatever awaits its import.
export { then as thenStep }

// -- Decisions -------------------------------------------------------------------------------------------------------

/** The decisions with the person's changes over them: a decision set, or the row's decision gone. */
export const over: {
  (changes: RowChanges): (decisions: SavedDecisions) => SavedDecisions
  (decisions: SavedDecisions, changes: RowChanges): SavedDecisions
} = dual(2, (decisions: SavedDecisions, changes: RowChanges): SavedDecisions => {
  const next: Record<string, RowDecision> = { ...decisions }
  for (const [rowId, change] of R.toEntries(changes)) {
    if (O.isSome(change)) next[rowId] = change.value
    else delete next[rowId]
  }
  return next
})

/** The changes as the server takes them: the rows to save and the rows whose decision was taken back. */
export const deltaOf = (changes: RowChanges): DecisionDelta => {
  const set: Record<string, RowDecision> = {}
  const clear: Array<string> = []
  for (const [rowId, change] of R.toEntries(changes)) {
    if (O.isSome(change)) set[rowId] = change.value
    else clear.push(rowId)
  }
  // The screen's own rows, as they are: their keys are checked as the save is encoded, as before.
  return DecisionDelta.make({ set, clear }, { disableChecks: true })
}

/**
 * What an action changed, from the decisions the screen showed before it and after it: the rows whose decision is
 * another, and the rows that have none any more. Both are the screen's own; neither is the server's picture.
 *
 * @example changesBetween({ before: { a: kept }, after: { b: out } }) // { a: none, b: some(out) }
 */
export const changesBetween = (pair: {
  readonly before: SavedDecisions
  readonly after: SavedDecisions
}): RowChanges => {
  const changes: Record<string, O.Option<RowDecision>> = {}
  for (const [rowId, decision] of R.toEntries(pair.after)) {
    if (!O.exists(R.get(pair.before, rowId), (earlier) => Eq.equals(earlier, decision))) {
      changes[rowId] = O.some(decision)
    }
  }
  for (const rowId of R.keys(pair.before)) {
    if (!R.has(pair.after, rowId)) changes[rowId] = O.none()
  }
  return changes
}

/**
 * The SKUs the person typed, as one text: a change means the server must say again which items are already there.
 * Only the rows where one was typed count.
 */
export const typedSkus = (decisions: SavedDecisions): string =>
  A.join(
    A.flatMap(R.toEntries(decisions), ([rowId, decision]) =>
      O.match(R.get(decision.edits, "sku"), { onNone: A.empty, onSome: (sku) => [`${rowId}=${sku}`] })
    ),
    "|"
  )

/** A row's decision with nothing in it. */
const nothingDecided: RowDecision = decisionFromFlags({})

/**
 * True when the two decisions of a row say the same: one with nothing in it says what none at all says.
 *
 * @example sameDecision(O.none(), O.some(decisionFromFlags({}))) // true
 */
export const sameDecision: {
  (other: O.Option<RowDecision>): (one: O.Option<RowDecision>) => boolean
  (one: O.Option<RowDecision>, other: O.Option<RowDecision>): boolean
} = dual(2, (one: O.Option<RowDecision>, other: O.Option<RowDecision>): boolean => {
  const meaningful = (decision: O.Option<RowDecision>) => O.filter(decision, (said) => !Eq.equals(said, nothingDecided))
  return Eq.equals(meaningful(one), meaningful(other))
})

/** True when two screens show the same decision on every row: one with nothing in it reads as none. */
const sameShown = (one: SavedDecisions, other: SavedDecisions): boolean =>
  A.every(A.dedupe([...R.keys(one), ...R.keys(other)]), (rowId) => sameDecision(R.get(one, rowId), R.get(other, rowId)))

/** These decisions of a row, each once. */
export const eachDecision = (several: ReadonlyArray<O.Option<RowDecision>>): ReadonlyArray<O.Option<RowDecision>> =>
  A.dedupeWith(several, (one, other) => sameDecision(one, other))

export const hasDecision: {
  (several: ReadonlyArray<O.Option<RowDecision>>, one: O.Option<RowDecision>): boolean
  (one: O.Option<RowDecision>): (several: ReadonlyArray<O.Option<RowDecision>>) => boolean
} = dual(2, (several: ReadonlyArray<O.Option<RowDecision>>, one: O.Option<RowDecision>): boolean =>
  A.some(several, (other) => sameDecision(other, one))
)

// -- What the draft holds --------------------------------------------------------------------------------------------

/** The person's changes that are not in a picture the screen has read yet, the latest over the earliest. */
export const mine = (draft: Draft): RowChanges => ({
  ...landedRows(draft),
  ...changesOf(flying(draft)),
  ...changesOf(draft.unsent),
  ...R.getSomes(R.map(draft.lines, (_line, rowId) => O.map(shownSide(draft, rowId), (side) => side.decision)))
})

/** What the screen shows: the server's decisions as held, with the person's own changes over them. */
export const shown = (draft: Draft): SavedDecisions => over(heldDecisions(draft), mine(draft))

/** True when the draft holds nothing of the person's that the server has not put in a picture the screen has read. */
export const settled = (draft: Draft): boolean =>
  O.isNone(draft.landed) && O.isNone(draft.flight) && R.isEmptyReadonlyRecord(draft.unsent)

/** How many of the person's decisions wait after a save the server did not take: 0 while one is on its way. */
export const notSaved = (draft: Draft): number =>
  O.isSome(draft.flight) || draft.waitsForPicture ? 0 : A.length(A.filter(R.values(draft.unsent), (side) => !side.live))

/**
 * A line as the screen draws it, with this tab's decision of the row that is on its way (`going`: the line's picks wait
 * for its answer, which may change what the server holds), and whether what the server holds is somebody else's or
 * another tab's (`since`). It is not where this tab's own decision of the row stands over it: the server holds, as far
 * as this tab can tell, an earlier decision of the person's or what a match left of one, and could not tell it from
 * somebody else's. The line then says what is saved, and not who saved it.
 */
export interface LineShown extends Line {
  readonly going: O.Option<O.Option<RowDecision>>
  readonly since: boolean
}

/** The lines above the review, as the screen draws them. */
export const linesShown = (draft: Draft): Readonly<Record<string, LineShown>> =>
  R.map(draft.lines, (line, rowId) => ({
    ...line,
    going: O.map(R.get(flying(draft), rowId), (side) => side.decision),
    // Said as somebody else's or another tab's only against a decision of this tab's that does not stand over it, over
    // a picture that says what the matches took back: with none, this tab may have written it itself, and the line
    // says what is saved. An answer newer than the picture held says what is stored, not what a match in between took
    // back of hers: until a picture of that revision is read, the line says what is saved too.
    since: O.exists(line.theirs, (theirs) => {
      const own = A.filter(line.sides, (side) => side.here && isGood(side))
      return (
        O.isSome(draft.held) &&
        rowSaidAt(draft, rowId) <= heldAt(draft) &&
        A.isReadonlyArrayNonEmpty(own) &&
        !A.some(own, (side) =>
          ownEarlier(
            draft,
            rowId,
            {
              ...side,
              seen: [...side.seen, ...O.match(R.get(draft.sentBefore, rowId), { onNone: A.empty, onSome: identity })]
            },
            theirs
          )
        )
      )
    })
  }))

/**
 * The draft let go, or ended: nothing of it is left. Its epoch goes on (the next visit's region is another one), and so
 * do its ids: the save that was out is remembered, so its answer, when it comes, is never taken for another's.
 *
 * @example startAgain(draft).unsent // {}
 */
export const startAgain = (draft: Draft): Draft => ({
  ...emptyDraft,
  epoch: draft.epoch + 1,
  lastId: draft.lastId,
  // What this tab sent of a row and may be on the server is still so on the next visit.
  sentBefore: draft.sentBefore,
  // Whoever lets a draft go with a save out accounts for its rows (kept, or named); `closing` says which it did not.
  strays: O.match(draft.flight, {
    onNone: () => draft.strays,
    onSome: (flight) => ({ ...draft.strays, [flight.id]: { rows: flight.rows, owed: [], closedAt: 0 } })
  })
})

// -- Naming ----------------------------------------------------------------------------------------------------------

/**
 * Several namings as one: each decision of each row once.
 *
 * @example eachOnce([decisionsIn(own), decisionsIn(closedTabs)]).rows // { "row-12": some(left out) }
 */
export const eachOnce = (several: ReadonlyArray<Named>): Named =>
  naming(
    A.flatMap(several, eachNamed),
    A.reduce(several, noRows, (all, one) => ({ ...all, ...one.theirs }))
  )

/**
 * Every decision of the person's in what a browser kept, to be named: waiting, a side of a line with what the server
 * held beside it, or left over by an import that was closed.
 *
 * @example decisionsIn(kept).rows // { "row-12": some(left out) }
 */
export const decisionsIn = (kept: Waiting): Named =>
  O.match(kept.leftOver, {
    onSome: identity,
    onNone: () =>
      naming(
        [
          ...R.toEntries(changesOf(kept.rows)),
          ...A.flatMap(R.toEntries(kept.lines), ([rowId, line]) =>
            A.map(line.sides, (side): OfRow => [rowId, side.decision])
          )
        ],
        R.getSomes(R.map(kept.lines, (line) => line.theirs))
      )
  })

/**
 * The person's decisions the server has not taken (waiting, on their way, on a line; or left over by an import that was
 * closed), for this browser to keep: none when there are none. The fate of a save that is out is not known after a
 * reload: what it carries may be on the server.
 */
export const waiting = (draft: Draft): O.Option<Waiting> => {
  if (draft.ended) {
    return O.map(draft.leftOver, (named) => ({
      rows: noSides,
      lines: {},
      confirms: draft.confirms,
      leftOver: O.some(named)
    }))
  }
  const { lines, unsent: rows } = landingUnknown(draft, flying(draft))
  return R.isEmptyReadonlyRecord(rows) && R.isEmptyReadonlyRecord(lines)
    ? O.none()
    : O.some({ rows, lines, confirms: draft.confirms, leftOver: O.none() })
}

// -- The confirm -----------------------------------------------------------------------------------------------------

/** The confirm of this id was not made: its rows go back, and the draft ends where a picture said so meanwhile. */
export const notConfirmed: {
  (
    draft: Draft,
    id: number,
    by: {
      readonly back: (draft: Draft, rows: Sides) => Draft
      readonly then: (back: Draft, rows: Sides) => Stepped
    }
  ): Stepped
  (
    id: number,
    by: {
      readonly back: (draft: Draft, rows: Sides) => Draft
      readonly then: (back: Draft, rows: Sides) => Stepped
    }
  ): (draft: Draft) => Stepped
} = dual(
  3,
  (
    draft: Draft,
    id: number,
    by: {
      readonly back: (draft: Draft, rows: Sides) => Draft
      readonly then: (back: Draft, rows: Sides) => Stepped
    }
  ): Stepped =>
    O.match(outWith(draft, id), {
      onNone: () => only(withoutStray(draft, id)),
      onSome: (rows) => {
        const back: Draft = { ...by.back(draft, rows), confirm: "idle" }
        return O.match(draft.closedSeen, { onNone: () => by.then(back, rows), onSome: (seen) => closing(back, seen) })
      }
    })
)

// -- The transition --------------------------------------------------------------------------------------------------

/**
 * What one event does to a draft, and what to do about it.
 *
 * @example step(emptyDraft, DraftEvent.ViewArrived({waiting: false, matches: [], takenBack: [],  revision: 4, decisions: {}, open: true, confirms: 0 })).draft.held // some: revision 4
 */
export const step: {
  (event: DraftEvent): (draft: Draft) => Stepped
  (draft: Draft, event: DraftEvent): Stepped
} = dual(2, (draft: Draft, event: DraftEvent): Stepped => {
  const stepped = transition(draft, event)
  // The import is asked for once per event, however many parts of the transition want a fresh picture.
  const asks = A.findFirstIndex(stepped.effects, DraftEffect.$is("Ask"))
  const effects = O.match(asks, {
    onNone: () => stepped.effects,
    onSome: (first) => A.filter(stepped.effects, (effect, at) => at === first || !DraftEffect.$is("Ask")(effect))
  })
  return told(draft, event, { draft: reached(lined(stepped.draft)), effects })
})

/**
 * The rule every transition is held to, whatever it did: when what the screen shows is another thing after an event
 * that was not the person's own decision, the region is told to start again. Its own state (the decisions it drew,
 * their undo history) would otherwise go on saying what it said, while the totals and the confirm say the new
 * thing. A transition that says so itself (with its own `announce`) is left as it is.
 */
const told = (before: Draft, event: DraftEvent, stepped: Stepped): Stepped => {
  if (A.some(stepped.effects, DraftEffect.$is("Restart")) || O.isNone(before.held)) return stepped
  // The person's own press is drawn by the region as she made it; where the screen shows another thing for it (the row
  // went onto a line: somebody decided it since), the region is drawn again from what is shown.
  if (DraftEvent.$is("Decided")(event)) {
    return sameShown(over(shown(before), event.changes), shown(stepped.draft))
      ? stepped
      : {
          draft: { ...stepped.draft, epoch: stepped.draft.epoch + 1 },
          effects: [...stepped.effects, DraftEffect.Restart({ announce: false })]
        }
  }
  // The draft was let go while nobody looked: the next visit reads it anew, and the region must too. A return inside
  // the idle time would otherwise find the region as it was, over a view that may have changed meanwhile.
  if (O.isNone(stepped.draft.held)) {
    return stepped.draft.onScreen
      ? stepped
      : { draft: stepped.draft, effects: [...stepped.effects, DraftEffect.Restart({ announce: false })] }
  }
  if (Eq.equals(shown(before), shown(stepped.draft))) return stepped
  // Said as a change on another screen only where it was one: not the person's own pick or press, a save refused, or
  // accepts taken back (said in their own words).
  const elsewhere =
    !DraftEvent.$is("Settled")(event) &&
    !DraftEvent.$is("ConfirmPressed")(event) &&
    !DraftEvent.$is("SaveRefused")(event) &&
    !A.some(stepped.effects, (effect) => DraftEffect.$is("Say")(effect) && Said.$is("AcceptsTakenBack")(effect.what))
  return {
    draft: { ...stepped.draft, epoch: stepped.draft.epoch + 1 },
    effects: [...stepped.effects, DraftEffect.Restart({ announce: elsewhere })]
  }
}
