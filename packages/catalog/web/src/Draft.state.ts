/**
 * The review's draft for one import: what it holds, the events that can happen to it and what it asks for, as the one
 * pure transition (`step`, in `Draft.rules.ts`) reads and writes them. The transition says what to send and what to ask;
 * it sends and asks nothing itself, so every ordering of what can happen is tested without a server. The model it is
 * built on:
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
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import {
  RowDecision as DecisionValue,
  decisionFromFlags
} from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

/** One row's decision, as the server keeps it. */
export type RowDecision = SavedDecisions[string]

/** What the person changed, row by row: a decision to save, or none where the row's decision was taken back. */
export type RowChanges = Readonly<Record<string, O.Option<RowDecision>>>

/** Several decisions of each row. */
export type Several = Readonly<Record<string, ReadonlyArray<O.Option<RowDecision>>>>

const ReturnedRows = S.Record(S.String, S.Option(DecisionValue))
const SeveralRows = S.Record(S.String, DecisionValue.pipe(S.Option, S.Array))
const RevisionByRow = S.Record(S.String, S.Int)

/** The server's decisions as one read or one answered save said them, with the draft's revision they belong to. */
export class Picture extends S.Opaque<Picture, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int,
    decisions: SavedDecisions
  }).annotate({ description: "A snapshot of the server decisions and the revision they belong to" })
) {}
export declare namespace Picture {
  export interface Encoded {
    readonly revision: number
    readonly decisions: SavedDecisions.Encoded
  }
}

/**
 * A decision the server did not apply: a column it rests on was matched again after it was made. `kind` says which
 * part of the row's decision it was (an accept when not said); `field` the field whose column was matched again.
 */
export type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"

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
) {
  /** Whether the server has left this side without a refusal. */
  static isGood(side: Side): boolean {
    return O.isNone(side.refused)
  }
}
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
export class Line extends S.Opaque<Line, { readonly brand: unique symbol }>()(
  S.Struct({
    sides: S.Array(Side),
    theirs: DecisionValue.pipe(S.Option, S.Option)
  }).annotate({ description: "The decisions still alive for a row and any comparison with the server" })
) {}
export declare namespace Line {
  export interface Encoded {
    readonly sides: ReadonlyArray<Side.Encoded>
    readonly theirs: O.Option<O.Option<DecisionValue.Encoded>>
  }
}

/** The lines above the review, by row. */
export type Lines = Readonly<Record<string, Line>>

/** Which answer of a row's line the person picked: what the server holds, or one of the sides, named by its decision. */
export const Keep = S.TaggedUnion({
  Theirs: {},
  Side: { decision: S.Option(DecisionValue) }
}).annotate({ description: "Which of a row’s competing decisions the person chose" })
export type Keep = typeof Keep.Type
export declare namespace Keep {
  export type Theirs = Extract<Keep, { readonly _tag: "Theirs" }>
  export namespace Theirs {
    export interface Encoded {
      readonly _tag: "Theirs"
    }
  }
  export type Side = Extract<Keep, { readonly _tag: "Side" }>
  export namespace Side {
    export interface Encoded {
      readonly _tag: "Side"
      readonly decision: O.Option<DecisionValue.Encoded>
    }
  }
  export type Encoded = Theirs.Encoded | Side.Encoded
}

/** One pick on one row's line. */
export class LinePick extends S.Opaque<LinePick, { readonly brand: unique symbol }>()(
  S.Struct({ rowId: S.String, keep: Keep }).annotate({ description: "One choice for one row’s decision line" })
) {}
export declare namespace LinePick {
  export interface Encoded {
    readonly rowId: string
    readonly keep: Keep.Encoded
  }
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
export class Waiting extends S.Opaque<Waiting, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.Record(S.String, Side),
    lines: S.Record(S.String, Line),
    confirms: S.Option(S.Int),
    leftOver: S.Option(Named)
  }).annotate({ description: "The unsent decisions and unresolved lines kept by this tab" })
) {}
export declare namespace Waiting {
  export interface Encoded {
    readonly rows: Readonly<Record<string, Side.Encoded>>
    readonly lines: Readonly<Record<string, Line.Encoded>>
    readonly confirms: O.Option<number>
    readonly leftOver: O.Option<Named.Encoded>
  }
}

/** A save or a confirm that is out: the id it was sent with, and the rows it carries. */
export class Flight extends S.Opaque<Flight, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int,
    rows: S.Record(S.String, Side)
  }).annotate({ description: "A request in flight and the rows it carries" })
) {}
export declare namespace Flight {
  export interface Encoded {
    readonly id: number
    readonly rows: Readonly<Record<string, Side.Encoded>>
  }
}

/**
 * A save nobody waits for any more: the rows it carried as they were sent (each on the revision it was made on), and
 * the rows of it nothing else accounts for. The draft that closed with it out named every row of it but those the
 * closed picture held as sent (`owed`, with that picture's revision `closedAt`); a row she decides again since is
 * accounted for by that decision. Its answer accounts for an owed row only: a decision is named or on a line once.
 */
export class Stray extends S.Opaque<Stray, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.Record(S.String, Side),
    owed: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
    closedAt: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0)))
  }).annotate({ description: "A save that stopped being awaited and the rows it still owes" })
) {}
export declare namespace Stray {
  export interface Encoded {
    readonly rows: Readonly<Record<string, Side.Encoded>>
    readonly owed: ReadonlyArray<string>
    readonly closedAt: number
  }
}

/**
 * Why the last confirm was not made, as the screen says it: nothing was imported, and the newer picture is being
 * read (`read` false: the button waits for it) or has been read, with how many rows it decides otherwise (`apart`; a
 * match changes no row) and the accepts the server took back because their column was matched again. Where the import
 * had not changed but a stored item the confirm compares with had, the server's sentence naming it (`said`).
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
    ),
    said: S.Option(S.String).pipe(
      S.annotateKey({
        description: "The server's words when a stored item the confirm compares with changed, not the import"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).annotate({ description: "A confirm held until its newer picture has been read" })
) {}
export declare namespace HeldBack {
  export interface Encoded {
    readonly read: boolean
    readonly apart: number
    readonly accepts: ReadonlyArray<StaleAccept.Encoded>
    readonly said: O.Option<string>
  }
}

/** One match's take-back as the draft reads it: the revision the match wrote, and the rows it names. */
export class TakenBackAt extends S.Opaque<TakenBackAt, { readonly brand: unique symbol }>()(
  S.Struct({ revision: S.Int, rows: S.Array(S.String) }).annotate({
    description: "The match revision and rows whose decisions it took back"
  })
) {}
export declare namespace TakenBackAt {
  export interface Encoded {
    readonly revision: number
    readonly rows: ReadonlyArray<string>
  }
}

/** A member of one organization, as this browser keeps records for them: a draft's owner, a tab's notices. */
export class MemberRef extends S.Opaque<MemberRef, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "The organization the member acts in" }),
    id: MemberId.annotateKey({ description: "The member" })
  }).annotate({ description: "A member of one organization, whom records in this browser are kept for" })
) {
  /** The member signed in, as the records of this browser are kept for them. */
  static readonly of = (member: Member): MemberRef =>
    MemberRef.make({ organizationId: member.organizationId, id: member.id })
}
export declare namespace MemberRef {
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly id: MemberId.Encoded
  }
}

/** The phase of a confirm from the press through the server answer. */
export const ConfirmPhase = LiteralKit(["idle", "waiting", "out"]).annotate({
  identifier: "ConfirmPhase",
  description: "No confirm, waiting for a save, or a confirm sent to the server"
})
export type ConfirmPhase = typeof ConfirmPhase.Type
export declare namespace ConfirmPhase {
  export type Encoded = "idle" | "waiting" | "out"
}

/**
 * One import's draft on this screen. What the screen shows is `held`, with the person's own changes over it in the
 * order they were made: `landed` (saved, but not yet in a picture the screen has read), `flight` and `unsent`; and this
 * tab's side of a line, where it stands over what the server holds.
 */
export class Draft extends S.Opaque<Draft, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The server's picture the screen follows: none until the import is first seen. */
    held: S.Option(Picture).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /**
     * What an answer said the server holds of some rows at `at`, kept over `held` until a picture of that revision or
     * later is read: somebody else saved in between, so `held` is behind and cannot be moved on by guessing.
     */
    landed: S.Option(
      S.Struct({
        rows: ReturnedRows,
        at: S.Int,
        said: RevisionByRow
      })
    ).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /** The save or the confirm that is out. One at a time: the next waits and then carries whatever changed since. */
    flight: S.Option(Flight).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /** The id of the last save or confirm sent: never used twice in a page, whatever ended or was let go since. */
    lastId: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    /** The saves sent and no longer waited for (the import was closed, or the draft let go): what each carried, by id. */
    strays: S.Record(S.String, Stray).pipe(S.withConstructorDefault(Effect.succeed({}))),
    unsent: S.Record(S.String, Side).pipe(S.withConstructorDefault(Effect.succeed({}))),
    /** The lines above the review: a row is never in `unsent` while its line has a decision that can be sent. */
    lines: S.Record(S.String, Line).pipe(S.withConstructorDefault(Effect.succeed({}))),
    /** The revisions at which the pictures seen say a column was matched. */
    matches: S.Array(S.Int).pipe(S.withConstructorDefault(Effect.succeed([]))),
    /** What each match took back, as the last picture says it: the revision it wrote, and the rows it names. */
    takenBack: S.Array(TakenBackAt).pipe(S.withConstructorDefault(Effect.succeed([]))),
    /**
     * A confirm was refused or lost without the server saying the draft had moved: nothing is sent until a picture
     * says whether the import can still be decided (a closed one names the rows; an open one has them sent).
     */
    waitsForPicture: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    /**
     * How many confirms the import had in the last picture seen (or, for rows kept from before a reload, the picture
     * they were decided over): none until known. More in a later picture means the import was confirmed since, and
     * opened again if it is open: rows still waiting from before that were never part of it.
     */
    confirms: S.Option(S.Int).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /**
     * A picture that arrived while the confirm waited for the person's save, and changed nothing the screen shows: its
     * revision, so the save's answer can tell whether it was this save's own picture or a later one.
     */
    seenWhileWaiting: S.Option(S.Int).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /** Goes up when the region must start again: the decisions under it changed, and not by the person's own hand. */
    epoch: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    /** A match made on this screen is on its way: the new view it brings is not announced as someone else's. */
    matching: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    /** The SKUs the person typed, as the server was last asked about them (`typedSkus`). */
    typed: S.String.pipe(S.withConstructorDefault(Effect.succeed(""))),
    /** The Review step is drawn. A draft nobody looks at is kept only while it holds something the server has not. */
    onScreen: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    /**
     * How many of the import's steps that follow the draft are drawn: `onScreen` while one is. Counted, since one step
     * is drawn before the one it replaces is told it has left (Review again, from the Result step).
     */
    screens: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    /**
     * Where the person's confirm is: not pressed; `waiting` for their save that is out to be answered; or `out`, sent
     * with the rows in `flight`. While it waits, a picture that arrives from anywhere but that save holds it back.
     */
    confirm: ConfirmPhase.pipe(S.withConstructorDefault(Effect.succeed(ConfirmPhase.Enum.idle))),
    /**
     * The last confirm was not made because the import had changed since the picture it was pressed on: said on the
     * screen until the person confirms again (`HeldBack`).
     */
    heldBack: S.Option(HeldBack).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /** How many presses of the confirm the lines above the review have stopped: 0 once no line is left. */
    stopped: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    /**
     * What the screen showed when the person pressed the confirm: a held-back confirm counts the rows decided otherwise
     * since against it, not picture by picture (a row changed and changed back is not decided otherwise).
     */
    pressedOn: SavedDecisions.pipe(S.withConstructorDefault(Effect.succeed({}))),
    /**
     * The revision a held-back confirm's newer picture must reach: once the screen holds it, the line says it was read
     * and the button is free. The server's own word sets it (the revision it moved to, or the one the confirm named).
     */
    heldUntil: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    /** The revision the confirm that is out (or was last sent) named. */
    confirmOn: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    /** The person's decisions an import that was closed never took: kept until the result has named them, never sent. */
    leftOver: S.Option(Named).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /**
     * A picture said the import was closed while this screen's own confirm was out: if that confirm turns out not to
     * be the one that closed it, the draft ends on this picture.
     */
    closedSeen: S.Option(Picture).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /** The draft ended because the import can no longer be decided: what is in `leftOver` waits to be named. */
    ended: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    /**
     * The decisions of the picture the draft ended on: rows taken up later from a tab that is gone are named as left
     * over unless that picture already holds them.
     */
    endedOn: SavedDecisions.pipe(S.withConstructorDefault(Effect.succeed({}))),
    /**
     * The person's decisions alive when the draft ended that the picture it ended on already said, so none was named. If
     * the import is opened again and says otherwise of one, it is named then (`arriving`), as it would have been had that
     * picture never come: a closed picture that arrives late must not let go a decision the reopened import lacks.
     */
    saidByClose: S.Option(Named).pipe(S.withConstructorDefault(Effect.succeedNone)),
    /**
     * Decisions of a row this tab or a closed tab of the person's sent, whose fate is not known, kept from a line she
     * let go (a refused decision dismissed, what is saved kept): the next decision of the row stands over them too, so
     * what the server holds of them is never said as somebody else's.
     */
    sentBefore: S.Record(S.String, DecisionValue.pipe(S.Option, S.Array)).pipe(
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).annotate({ description: "The catalog review draft on one screen" })
) {
  /** The rows that are out. */
  static flying(draft: Draft): Sides {
    return O.match(draft.flight, { onNone: () => ({}), onSome: (flight) => flight.rows })
  }

  /** The rows an answer said the server holds, over the picture held. */
  static landedRows(draft: Draft): RowChanges {
    return O.match(draft.landed, { onNone: () => ({}), onSome: (landed) => landed.rows })
  }

  /** The revision of the picture held, or 0 before one is. */
  static heldAt(draft: Draft): number {
    return O.match(draft.held, { onNone: () => 0, onSome: (held) => held.revision })
  }

  /** The decisions of the picture held. */
  static heldDecisions(draft: Draft): SavedDecisions {
    return O.match(draft.held, { onNone: (): SavedDecisions => ({}), onSome: (held) => held.decisions })
  }

  /** The decisions the server is known to hold: the picture held, with what answers have said since over it. */
  static known(draft: Draft): SavedDecisions {
    return over(Draft.heldDecisions(draft), Draft.landedRows(draft))
  }
}
export declare namespace Draft {
  export interface Encoded {
    readonly held: O.Option<Picture.Encoded>
    readonly landed: O.Option<{
      readonly rows: Readonly<Record<string, O.Option<DecisionValue.Encoded>>>
      readonly at: number
      readonly said: Readonly<Record<string, number>>
    }>
    readonly flight: O.Option<Flight.Encoded>
    readonly lastId: number
    readonly strays: Readonly<Record<string, Stray.Encoded>>
    readonly unsent: Readonly<Record<string, Side.Encoded>>
    readonly lines: Readonly<Record<string, Line.Encoded>>
    readonly matches: ReadonlyArray<number>
    readonly takenBack: ReadonlyArray<TakenBackAt.Encoded>
    readonly waitsForPicture: boolean
    readonly confirms: O.Option<number>
    readonly seenWhileWaiting: O.Option<number>
    readonly epoch: number
    readonly matching: boolean
    readonly typed: string
    readonly onScreen: boolean
    readonly screens: number
    readonly confirm: ConfirmPhase.Encoded
    readonly heldBack: O.Option<HeldBack.Encoded>
    readonly stopped: number
    readonly pressedOn: SavedDecisions.Encoded
    readonly heldUntil: number
    readonly confirmOn: number
    readonly leftOver: O.Option<Named.Encoded>
    readonly closedSeen: O.Option<Picture.Encoded>
    readonly ended: boolean
    readonly endedOn: SavedDecisions.Encoded
    readonly saidByClose: O.Option<Named.Encoded>
    readonly sentBefore: Readonly<Record<string, ReadonlyArray<O.Option<DecisionValue.Encoded>>>>
  }
}

/** A draft of an import nobody has opened: nothing held, nothing of the person's. */
export const emptyDraft = Draft.make({})

/** Everything that can happen to a draft. */
export const DraftEvent = S.TaggedUnion({
  /**
   * A step of the import that follows its draft is drawn, the first time or again. `kept`: what this browser kept from
   * before a reload, read when the step is drawn.
   */
  Opened: { kept: S.Option(Waiting) },
  /** A step of the import that follows its draft left the screen. */
  Left: {},
  /**
   * What a tab of the person's that is gone (closed or crashed) kept for this import, taken up by this tab; or, with
   * `here`, what this tab itself kept, read after its step had opened.
   */
  TakenUp: { kept: Waiting, here: S.Boolean },
  /** The person changed these rows. */
  Decided: { changes: ReturnedRows },
  /**
   * The server answered the save of this id: the draft is at `revision`, and `changed` says whether this save is
   * what moved it there. When it changed nothing (the server already held every row as sent), `revision` is not the
   * person's own next one: it is wherever the draft had got to, with whatever others decided on the way.
   */
  SaveAnswered: {
    id: S.Int,
    revision: S.Int,
    changed: S.Boolean,
    notApplied: S.Array(StaleAccept),
    decidedSince: DecidedSince.pipe(S.toType, S.Array)
  },
  /** The save did not get through (the network, a server error): the rows are not lost, and wait. */
  SaveFailed: { id: S.Int },
  /**
   * The save was not taken because nobody is signed in: not a refusal. The rows wait, kept in this browser, and are
   * sent after the person signs in again.
   */
  SaveSignedOut: { id: S.Int },
  /** The person pressed "Save again". */
  SaveAgain: {},
  /**
   * The server refused the rows (the import was confirmed or removed meanwhile, the role was taken away), with its
   * sentence for the person.
   */
  SaveRefused: { id: S.Int, reason: S.String },
  /** The person settled lines: which answer of each row stands. A refused decision is never sent by it. */
  Settled: { picks: S.Array(LinePick) },
  /**
   * A picture of the import arrived: a read, a match's answer, a card's Continue. `open`: whether the import can
   * still be decided; a picture of one that cannot ends the draft.
   */
  ViewArrived: {
    revision: S.Int,
    decisions: SavedDecisions,
    open: S.Boolean,
    confirms: S.Int,
    waiting: S.Boolean,
    matches: S.Array(S.Int),
    takenBack: S.Array(TakenBackAt)
  },
  MatchStarted: {},
  MatchEnded: {},
  /** The person pressed the confirm button. */
  ConfirmPressed: {},
  /**
   * The server made the confirm, and answered with the import as it now is: closed, with these decisions. Rows the
   * person decided while it was out were not part of it.
   */
  ConfirmDone: { revision: S.Int, decisions: SavedDecisions, id: S.Int },
  /**
   * The server refused the confirm and wrote nothing: the draft is at another revision than the one it named, or, at
   * that same `revision`, a stored item the confirm compares with changed, which its `reason` names.
   */
  ConfirmMoved: { id: S.Int, revision: S.Int, reason: S.String },
  /**
   * The confirm did not get through, or was refused for another reason (the import is closed): what was written is
   * not known until the import is read again.
   */
  ConfirmFailed: { id: S.Int },
  /** The server refused the confirm and wrote nothing: it carried accepts made before their column was matched again. */
  ConfirmStale: { id: S.Int, accepts: S.Array(StaleAccept) },
  /** The result screen has shown the rows that were left over. */
  LeftOverNamed: {}
}).annotate({ description: "An event received by the review draft" })
export type DraftEvent = typeof DraftEvent.Type
export declare namespace DraftEvent {
  export type Opened = Extract<DraftEvent, { readonly _tag: "Opened" }>
  export namespace Opened {
    export interface Encoded {
      readonly _tag: "Opened"
      readonly kept: O.Option<Waiting.Encoded>
    }
  }
  export type Left = Extract<DraftEvent, { readonly _tag: "Left" }>
  export namespace Left {
    export interface Encoded {
      readonly _tag: "Left"
    }
  }
  export type TakenUp = Extract<DraftEvent, { readonly _tag: "TakenUp" }>
  export namespace TakenUp {
    export interface Encoded {
      readonly _tag: "TakenUp"
      readonly kept: Waiting.Encoded
      readonly here: boolean
    }
  }
  export type Decided = Extract<DraftEvent, { readonly _tag: "Decided" }>
  export namespace Decided {
    export interface Encoded {
      readonly _tag: "Decided"
      readonly changes: Readonly<Record<string, O.Option<DecisionValue.Encoded>>>
    }
  }
  export type SaveAnswered = Extract<DraftEvent, { readonly _tag: "SaveAnswered" }>
  export namespace SaveAnswered {
    export interface Encoded {
      readonly _tag: "SaveAnswered"
      readonly id: number
      readonly revision: number
      readonly changed: boolean
      readonly notApplied: ReadonlyArray<StaleAccept.Encoded>
      readonly decidedSince: ReadonlyArray<DecidedSince>
    }
  }
  export type SaveFailed = Extract<DraftEvent, { readonly _tag: "SaveFailed" }>
  export namespace SaveFailed {
    export interface Encoded {
      readonly _tag: "SaveFailed"
      readonly id: number
    }
  }
  export type SaveSignedOut = Extract<DraftEvent, { readonly _tag: "SaveSignedOut" }>
  export namespace SaveSignedOut {
    export interface Encoded {
      readonly _tag: "SaveSignedOut"
      readonly id: number
    }
  }
  export type SaveAgain = Extract<DraftEvent, { readonly _tag: "SaveAgain" }>
  export namespace SaveAgain {
    export interface Encoded {
      readonly _tag: "SaveAgain"
    }
  }
  export type SaveRefused = Extract<DraftEvent, { readonly _tag: "SaveRefused" }>
  export namespace SaveRefused {
    export interface Encoded {
      readonly _tag: "SaveRefused"
      readonly id: number
      readonly reason: string
    }
  }
  export type Settled = Extract<DraftEvent, { readonly _tag: "Settled" }>
  export namespace Settled {
    export interface Encoded {
      readonly _tag: "Settled"
      readonly picks: ReadonlyArray<LinePick.Encoded>
    }
  }
  export type ViewArrived = Extract<DraftEvent, { readonly _tag: "ViewArrived" }>
  export namespace ViewArrived {
    export interface Encoded {
      readonly _tag: "ViewArrived"
      readonly revision: number
      readonly decisions: SavedDecisions.Encoded
      readonly open: boolean
      readonly confirms: number
      readonly waiting: boolean
      readonly matches: ReadonlyArray<number>
      readonly takenBack: ReadonlyArray<TakenBackAt.Encoded>
    }
  }
  export type MatchStarted = Extract<DraftEvent, { readonly _tag: "MatchStarted" }>
  export namespace MatchStarted {
    export interface Encoded {
      readonly _tag: "MatchStarted"
    }
  }
  export type MatchEnded = Extract<DraftEvent, { readonly _tag: "MatchEnded" }>
  export namespace MatchEnded {
    export interface Encoded {
      readonly _tag: "MatchEnded"
    }
  }
  export type ConfirmPressed = Extract<DraftEvent, { readonly _tag: "ConfirmPressed" }>
  export namespace ConfirmPressed {
    export interface Encoded {
      readonly _tag: "ConfirmPressed"
    }
  }
  export type ConfirmDone = Extract<DraftEvent, { readonly _tag: "ConfirmDone" }>
  export namespace ConfirmDone {
    export interface Encoded {
      readonly _tag: "ConfirmDone"
      readonly revision: number
      readonly decisions: SavedDecisions.Encoded
      readonly id: number
    }
  }
  export type ConfirmMoved = Extract<DraftEvent, { readonly _tag: "ConfirmMoved" }>
  export namespace ConfirmMoved {
    export interface Encoded {
      readonly _tag: "ConfirmMoved"
      readonly id: number
      readonly revision: number
      readonly reason: string
    }
  }
  export type ConfirmFailed = Extract<DraftEvent, { readonly _tag: "ConfirmFailed" }>
  export namespace ConfirmFailed {
    export interface Encoded {
      readonly _tag: "ConfirmFailed"
      readonly id: number
    }
  }
  export type ConfirmStale = Extract<DraftEvent, { readonly _tag: "ConfirmStale" }>
  export namespace ConfirmStale {
    export interface Encoded {
      readonly _tag: "ConfirmStale"
      readonly id: number
      readonly accepts: ReadonlyArray<StaleAccept.Encoded>
    }
  }
  export type LeftOverNamed = Extract<DraftEvent, { readonly _tag: "LeftOverNamed" }>
  export namespace LeftOverNamed {
    export interface Encoded {
      readonly _tag: "LeftOverNamed"
    }
  }
  export type Encoded =
    | Opened.Encoded
    | Left.Encoded
    | TakenUp.Encoded
    | Decided.Encoded
    | SaveAnswered.Encoded
    | SaveFailed.Encoded
    | SaveSignedOut.Encoded
    | SaveAgain.Encoded
    | SaveRefused.Encoded
    | Settled.Encoded
    | ViewArrived.Encoded
    | MatchStarted.Encoded
    | MatchEnded.Encoded
    | ConfirmPressed.Encoded
    | ConfirmDone.Encoded
    | ConfirmMoved.Encoded
    | ConfirmFailed.Encoded
    | ConfirmStale.Encoded
    | LeftOverNamed.Encoded
}

/** What the person is told, in the machine's own terms: said only when the thing it is about was really out. */
export const Said = S.TaggedUnion({
  /** A save did not get through: the rows are on the screen, not saved yet, and wait to be sent again. */
  NotSaved: {},
  /** A save was not taken because nobody is signed in: the rows wait, and are sent after sign-in. */
  SignedOut: {},
  /** The server refused a save: the rows it carried are on lines above the review, with `reason`. */
  Refused: { reason: S.String },
  /** Decisions were not applied (a column they rest on was matched again): each row shows what it now reads. */
  AcceptsTakenBack: { accepts: S.Array(StaleAccept) },
  /** Rows sent while the review is not on screen were decided otherwise since: they are on lines there. */
  DecidedSince: { rows: S.Array(S.String) },
  /**
   * Rows sent while the review is not on screen were not written, and what the server holds of each is, as far as this
   * tab can tell, an earlier decision of the person's or what a match left of one: they are on lines there, which say
   * what is saved and not who saved it.
   */
  SavedOtherwise: { rows: S.Array(S.String) },
  /**
   * The person's decisions outlived a confirm of the import (it was confirmed, and opened again, before they were
   * sent): they were not part of it and are not sent into it.
   */
  Outlived: Named.fields
}).annotate({ description: "What a draft transition tells the person" })
export type Said = typeof Said.Type
export declare namespace Said {
  export type NotSaved = Extract<Said, { readonly _tag: "NotSaved" }>
  export namespace NotSaved {
    export interface Encoded {
      readonly _tag: "NotSaved"
    }
  }
  export type SignedOut = Extract<Said, { readonly _tag: "SignedOut" }>
  export namespace SignedOut {
    export interface Encoded {
      readonly _tag: "SignedOut"
    }
  }
  export type Refused = Extract<Said, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
      readonly reason: string
    }
  }
  export type AcceptsTakenBack = Extract<Said, { readonly _tag: "AcceptsTakenBack" }>
  export namespace AcceptsTakenBack {
    export interface Encoded {
      readonly _tag: "AcceptsTakenBack"
      readonly accepts: ReadonlyArray<StaleAccept.Encoded>
    }
  }
  export type DecidedSince = Extract<Said, { readonly _tag: "DecidedSince" }>
  export namespace DecidedSince {
    export interface Encoded {
      readonly _tag: "DecidedSince"
      readonly rows: ReadonlyArray<string>
    }
  }
  export type SavedOtherwise = Extract<Said, { readonly _tag: "SavedOtherwise" }>
  export namespace SavedOtherwise {
    export interface Encoded {
      readonly _tag: "SavedOtherwise"
      readonly rows: ReadonlyArray<string>
    }
  }
  export type Outlived = Extract<Said, { readonly _tag: "Outlived" }>
  export namespace Outlived {
    export interface Encoded {
      readonly _tag: "Outlived"
      readonly rows: Named.Encoded["rows"]
      readonly beside: Named.Encoded["beside"]
      readonly theirs: Named.Encoded["theirs"]
    }
  }
  export type Encoded =
    | NotSaved.Encoded
    | SignedOut.Encoded
    | Refused.Encoded
    | AcceptsTakenBack.Encoded
    | DecidedSince.Encoded
    | SavedOtherwise.Encoded
    | Outlived.Encoded
}

/** What the transition asks of whoever runs it. */
export const DraftEffect = S.TaggedUnion({
  /**
   * Send these rows to the server, each made on the revision `madeOn` names and, where it waited, to be written over
   * what `over` names only; say how it went with `SaveAnswered`, `SaveFailed`, `SaveSignedOut` or `SaveRefused`, and
   * this id.
   */
  Send: { id: S.Int, delta: DecisionDelta, madeOn: RevisionByRow, over: SeveralRows },
  /** Tell the person. */
  Say: { what: Said },
  /** Ask the server for the import again. */
  Ask: {},
  /** The person's own save moved the draft on by one: put that into the view held, with no request. */
  Put: Picture.fields,
  /** The decisions under the region changed: draw it again from what is shown now. `announce`: say it was elsewhere. */
  Restart: { announce: S.Boolean },
  /**
   * Confirm the import as the screen shows it: the picture of `revision`, with the person's rows the server has not
   * been sent. Sent once; say how it went with `ConfirmDone`, `ConfirmMoved`, `ConfirmStale` or `ConfirmFailed`, and
   * this id.
   */
  Confirm: { id: S.Int, delta: DecisionDelta, madeOn: RevisionByRow, revision: S.Int }
}).annotate({ description: "Work a draft transition asks its caller to perform" })
export type DraftEffect = typeof DraftEffect.Type
export declare namespace DraftEffect {
  export type Send = Extract<DraftEffect, { readonly _tag: "Send" }>
  export namespace Send {
    export interface Encoded {
      readonly _tag: "Send"
      readonly id: number
      readonly delta: DecisionDelta.Encoded
      readonly madeOn: MadeOn
      readonly over: Readonly<Record<string, ReadonlyArray<O.Option<DecisionValue.Encoded>>>>
    }
  }
  export type Say = Extract<DraftEffect, { readonly _tag: "Say" }>
  export namespace Say {
    export interface Encoded {
      readonly _tag: "Say"
      readonly what: Said.Encoded
    }
  }
  export type Ask = Extract<DraftEffect, { readonly _tag: "Ask" }>
  export namespace Ask {
    export interface Encoded {
      readonly _tag: "Ask"
    }
  }
  export type Put = Extract<DraftEffect, { readonly _tag: "Put" }>
  export namespace Put {
    export interface Encoded {
      readonly _tag: "Put"
      readonly revision: number
      readonly decisions: SavedDecisions.Encoded
    }
  }
  export type Restart = Extract<DraftEffect, { readonly _tag: "Restart" }>
  export namespace Restart {
    export interface Encoded {
      readonly _tag: "Restart"
      readonly announce: boolean
    }
  }
  export type Confirm = Extract<DraftEffect, { readonly _tag: "Confirm" }>
  export namespace Confirm {
    export interface Encoded {
      readonly _tag: "Confirm"
      readonly id: number
      readonly delta: DecisionDelta.Encoded
      readonly madeOn: MadeOn
      readonly revision: number
    }
  }
  export type Encoded = Send.Encoded | Say.Encoded | Ask.Encoded | Put.Encoded | Restart.Encoded | Confirm.Encoded
}

/** A transition's answer: the draft after it, and what to do. */
export class Stepped extends S.Opaque<Stepped, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: Draft,
    effects: S.Array(DraftEffect).pipe(
      S.annotateKey({ description: "What is to be done about the draft, in order: none for most steps" }),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).annotate({ description: "A draft after one step of the machine, and what is to be done about it" })
) {}
export declare namespace Stepped {
  export interface Encoded {
    readonly draft: Draft.Encoded
    readonly effects: ReadonlyArray<DraftEffect.Encoded>
  }
}

export const none: ReadonlyArray<DraftEffect> = []

/** A draft with nothing to do about it. */
export const only = (draft: Draft): Stepped => Stepped.make({ draft }, { disableChecks: true })

/** Two answers in a row: what the first did, then what the second does to its draft. */
const then: {
  (first: Stepped, next: (draft: Draft) => Stepped): Stepped
  (next: (draft: Draft) => Stepped): (first: Stepped) => Stepped
} = dual(2, (first: Stepped, next: (draft: Draft) => Stepped): Stepped => {
  const second = next(first.draft)
  return Stepped.make({ draft: second.draft, effects: [...first.effects, ...second.effects] }, { disableChecks: true })
})

// Under another name: a module that exports `then` is taken for a promise by whatever awaits its import.
export { then as thenStep }

// -- Decisions -------------------------------------------------------------------------------------------------------

/** The decisions with the person's changes over them: a decision set, or the row's decision gone. */
export const over: {
  (changes: RowChanges): (decisions: SavedDecisions) => SavedDecisions
  (decisions: SavedDecisions, changes: RowChanges): SavedDecisions
} = dual(2, (decisions: SavedDecisions, changes: RowChanges): SavedDecisions =>
  // A changed row keeps its place, a row taken back leaves it, and a newly decided row comes after the rest.
  R.union(
    R.getSomes(
      R.map(decisions, (decision, rowId) =>
        O.match(R.get(changes, rowId), { onNone: () => O.some(decision), onSome: (change) => change })
      )
    ),
    R.getSomes(changes),
    (changed) => changed
  )
)

/** The changes as the server takes them: the rows to save and the rows whose decision was taken back. */
export const deltaOf = (changes: RowChanges): DecisionDelta =>
  // The screen's own rows, as they are: their keys are checked as the save is encoded, as before.
  DecisionDelta.make({ set: R.getSomes(changes), clear: R.keys(R.filter(changes, O.isNone)) }, { disableChecks: true })

/**
 * What an action changed, from the decisions the screen showed before it and after it: the rows whose decision is
 * another, and the rows that have none any more. Both are the screen's own; neither is the server's picture.
 *
 * @example changesBetween({ before: { a: kept }, after: { b: out } }) // { a: none, b: some(out) }
 */
export const changesBetween = (pair: { readonly before: SavedDecisions; readonly after: SavedDecisions }): RowChanges =>
  // The two halves name different rows: the rows decided otherwise first, then the rows with no decision any more.
  R.union(
    R.map(
      R.filter(
        pair.after,
        (decision, rowId) => !O.exists(R.get(pair.before, rowId), (earlier) => Eq.equals(earlier, decision))
      ),
      (decision): O.Option<RowDecision> => O.some(decision)
    ),
    R.map(
      R.filter(pair.before, (_, rowId) => !R.has(pair.after, rowId)),
      (): O.Option<RowDecision> => O.none()
    ),
    (changed) => changed
  )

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

/** True when the draft holds nothing of the person's that the server has not put in a picture the screen has read. */
export const settled = (draft: Draft): boolean =>
  O.isNone(draft.landed) && O.isNone(draft.flight) && R.isEmptyReadonlyRecord(draft.unsent)

/** How many of the person's decisions wait after a save the server did not take: 0 while one is on its way. */
export const notSaved = (draft: Draft): number =>
  O.isSome(draft.flight) || draft.waitsForPicture ? 0 : A.length(A.filter(R.values(draft.unsent), (side) => !side.live))

/**
 * The draft let go, or ended: nothing of it is left. Its epoch goes on (the next visit's region is another one), and so
 * do its ids: the save that was out is remembered, so its answer, when it comes, is never taken for another's.
 *
 * @example startAgain(draft).unsent // {}
 */
export const startAgain = (draft: Draft): Draft =>
  Draft.make(
    {
      epoch: draft.epoch + 1,
      lastId: draft.lastId,
      // What this tab sent of a row and may be on the server is still so on the next visit.
      sentBefore: draft.sentBefore,
      // Whoever lets a draft go with a save out accounts for its rows (kept, or named); `closing` says which it did not.
      strays: O.match(draft.flight, {
        onNone: () => draft.strays,
        onSome: (flight) => ({
          ...draft.strays,
          [flight.id]: Stray.make({ rows: flight.rows }, { disableChecks: true })
        })
      })
    },
    { disableChecks: true }
  )
