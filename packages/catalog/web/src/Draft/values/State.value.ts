/**
 * The review draft held by one page for one import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision as DecisionValue } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { $I } from "../../internal/identity.ts"
import { ConfirmPhase } from "./ConfirmPhase.value.ts"
import { Flight } from "./Flight.value.ts"
import { HeldBack } from "./HeldBack.value.ts"
import { Line } from "./Line.value.ts"
import { Named } from "./Named.value.ts"
import { Picture } from "./Picture.value.ts"
import { ReturnedRows } from "./ReturnedRows.value.ts"
import { RevisionByRow } from "./RevisionByRow.value.ts"
import { Side } from "./Side.value.ts"
import { Stray } from "./Stray.value.ts"
import { TakenBackAt } from "./TakenBackAt.value.ts"

/**
 * One row's decision, as the server keeps it.
 *
 * @category models
 */
export type RowDecision = SavedDecisions[string]

/**
 * What the person changed, row by row: a decision to save, or none where the row's decision was taken back.
 *
 * @category models
 */
export type RowChanges = R.ReadonlyRecord<string, O.Option<RowDecision>>

/**
 * Several decisions of each row.
 *
 * @category models
 */
export type Several = R.ReadonlyRecord<string, ReadonlyArray<O.Option<RowDecision>>>

/**
 * For each of the person's rows, the revision of the picture its decision was made on, as a save names it.
 *
 * @category models
 */
export type MadeOn = R.ReadonlyRecord<string, number>

/**
 * The catalog review draft on one screen
 *
 * **Details**
 *
 * One import's draft on this screen. What the screen shows is `held`, with the person's own changes over it in the
 * order they were made: `landed` (saved, but not yet in a picture the screen has read), `flight` and `unsent`; and this
 * tab's side of a line, where it stands over what the server holds.
 *
 * @see {@link State.Encoded} for fields such as `held` and `landed`
 * @category models
 */
export class State extends S.Opaque<State, { readonly brand: unique symbol }>()(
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
    strays: S.Record(S.String, Stray).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, Stray>()))),
    unsent: S.Record(S.String, Side).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, Side>()))),
    /** The lines above the review: a row is never in `unsent` while its line has a decision that can be sent. */
    lines: S.Record(S.String, Line).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, Line>()))),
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
    confirm: ConfirmPhase.pipe(S.withConstructorDefault(Effect.succeed(ConfirmPhase.Enum.Idle))),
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
    pressedOn: SavedDecisions.pipe(S.withConstructorDefault(Effect.succeed(R.empty()))),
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
    endedOn: SavedDecisions.pipe(S.withConstructorDefault(Effect.succeed(R.empty()))),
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
      S.withConstructorDefault(Effect.succeed(R.empty()))
    )
  }).pipe($I.annotate("State", { description: "The catalog review draft on one screen" }))
) {}
export declare namespace State {
  /**
   * The draft as encoded by its schema, with each decision represented by its stored flags.
   *
   * @see {@link State} for the schema that checks fields such as `held` and `landed`
   * @category models
   */
  export interface Encoded {
    readonly held: O.Option<Picture.Encoded>
    readonly landed: O.Option<{
      readonly rows: R.ReadonlyRecord<string, O.Option<DecisionValue.Encoded>>
      readonly at: number
      readonly said: R.ReadonlyRecord<string, number>
    }>
    readonly flight: O.Option<Flight.Encoded>
    readonly lastId: number
    readonly strays: R.ReadonlyRecord<string, Stray.Encoded>
    readonly unsent: R.ReadonlyRecord<string, Side.Encoded>
    readonly lines: R.ReadonlyRecord<string, Line.Encoded>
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
    readonly sentBefore: R.ReadonlyRecord<string, ReadonlyArray<O.Option<DecisionValue.Encoded>>>
  }
}
