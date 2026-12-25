/**
 * One command of the review: the rejections only it returns, what its decision decides of it, what it answers, and
 * what the decision's rules ask of an act of it (`changesNothing`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import type { Actor } from "../../Actor/Actor.context.ts"
import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { commandText } from "../../CommandText.rules.ts"
import { Import } from "../../Import/Import.aggregate.ts"
import { ConfirmedSince, ImportNotFound, MatchedSince, NotOpen, NotPermitted } from "../../Import/Import.rejection.ts"
import type * as ImportState from "../../Import/Import.state.ts"
import * as ActCounted from "../../Import/events/ActCounted.event.ts"
import { Row } from "../../Row/Row.aggregate.ts"
import * as RowState from "../../Row/Row.state.ts"
import * as RowDecided from "../../Row/events/RowDecided.event.ts"
import { $I } from "../../internal/identity.ts"
import { rejectionUnion } from "../../internal/rejectionUnion.ts"
import { Change, RedoneChange } from "../../values/Change.value.ts"
import { Flags } from "../../values/Flags.value.ts"
import { FlagsText } from "../../values/FlagsText.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Label } from "../../values/Label.value.ts"
import { RowKey } from "../../values/RowKey.id.ts"
import { Step } from "../../values/Step.value.ts"
import type { RowReviewRefusal } from "../Review.rejection.ts"
import { GroupedSince, UndoneSince, openRowReview, whose } from "../Review.rejection.ts"
import { replyToRow } from "../ReviewReply.rules.ts"
import { ActionNoticeText, actionNoticeField } from "../values/ActionNotice.value.ts"

/**
 * Someone decided the row since the sender last saw it: whose decision is there
 *
 * **Details**
 *
 * The row holds a decision its sender did not see: `by` is whose it is and `change` is the change that recorded it.
 *
 * @category errors
 */
export class DecidedSince extends Domain.Rejection(
  "DecidedSince",
  whose,
  $I.named("DecidedSince", {
    description: "Someone decided the row since the sender last saw it: whose decision is there"
  })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly is = S.is(this)
}

/**
 * The decision the sender saw was taken back, and an older one is there again: whose
 *
 * **Details**
 *
 * `by` is whose the older decision is and `change` is the change that recorded it. Nobody decided the row since; the
 * one who made the decision the sender saw took it back.
 *
 * @category errors
 */
export class PutBackSince extends Domain.Rejection(
  "PutBackSince",
  whose,
  $I.named("PutBackSince", {
    description: "The decision the sender saw was taken back, and an older one is there again: whose"
  })
) {}

/**
 * The decision the sender saw on the row was taken back
 *
 * **Details**
 *
 * The row has no decision now.
 *
 * @category errors
 */
export class NoLongerThere extends Domain.Rejection(
  "NoLongerThere",
  {},
  $I.named("NoLongerThere", { description: "The decision the sender saw on the row was taken back" })
) {}

/**
 * Decide one row of an import's review, naming the decision the sender saw there
 *
 * **Details**
 *
 * `sawGroup`: the import's last act on a group as the sender's screen has it. `covered`: a group in force on this row
 * was decided after the row's own decision, so the row is not as its own instance has it. `asItReads`: on such a row,
 * the act leaves it reading as it reads now through its groups, so it changes nothing. Both are the sender's word,
 * worked out by the screen from what it received. `opening`: how many times the import had been confirmed when the act
 * was made. `saw`: the change that recorded the decision the sender saw on the row, or 0 for none. `sawUndone`: the
 * change the row's last undo took back, as the sender's screen has it, or 0 for none. `madeOn`: the import's matching
 * the act was made on, whatever it decides.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
 */
export class Command extends Domain.Command(
  "DecideRow",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      row: RowKey,
      step: Step,
      sawGroup: Change,
      covered: S.Boolean,
      asItReads: S.Boolean,
      opening: S.Int,
      saw: Change,
      sawUndone: Change,
      flags: Flags.pipe(commandText(FlagsText)),
      madeOn: S.Int,
      label: Label,
      notice: actionNoticeField,
      redoes: RedoneChange
    },
    events: [RowDecided.Event, ActCounted.Event],
    rejects: [
      NotPermitted,
      ImportNotFound,
      NotOpen,
      ConfirmedSince,
      GroupedSince,
      DecidedSince,
      PutBackSince,
      NoLongerThere,
      MatchedSince,
      UndoneSince
    ],
    reply: {
      change: Change.pipe(
        S.annotateKey({ description: "The change that recorded the act, or 0 when nothing was recorded" })
      )
    }
  },
  $I.named("DecideRow", {
    description: "Decide one row of an import's review, naming the decision the sender saw there"
  })
) {
  /** The rejection schemas this command declares, checked together at its caller. */
  static readonly Rejection = rejectionUnion(this.rejects)

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DecideRow"
    readonly importId: string
    readonly row: string
    readonly step: string
    readonly sawGroup: number
    readonly covered: boolean
    readonly asItReads: boolean
    readonly opening: number
    readonly saw: number
    readonly sawUndone: number
    readonly flags: string
    readonly madeOn: number
    readonly label: string
    readonly notice?: ActionNoticeText.Encoded
    readonly redoes?: number | undefined
  }
}

/**
 * The act would leave the row reading as it reads: on a row a group in force covers since its own decision, as its
 * sender says (`asItReads`); on any other, its text and its matching are what the row's own instance holds.
 *
 * **Example** (The row's own text, and the sender's word)
 *
 * ```ts
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as Level from "@inventory/catalog-domain/values/Level.value"
 * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
 * import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
 * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
 *
 * const row = RowState.Decided.make({
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   organizationId: "org-1",
 *   change: 4,
 *   by: "dana",
 *   step: "s-1",
 *   flags: '{"kept":true}',
 *   madeOn: 1,
 *   label: "Keep",
 *   under: Level.noLevel,
 *   below: "",
 *   belowSize: 0,
 *   undone: Undone.noUndo
 * })
 * const act = (flags: string, covered: boolean, asItReads: boolean) => ({
 *   row,
 *   command: { flags, madeOn: 1, covered, asItReads }
 * })
 *
 * DecideRow.changesNothing(act('{"kept":true}', false, false)) // => true
 * DecideRow.changesNothing(act('{"kept":false}', false, false)) // => false
 * DecideRow.changesNothing(act('{"kept":false}', true, true)) // => true
 * ```
 *
 * @category predicates
 */
export const changesNothing = (act: {
  readonly row: RowState.State
  readonly command: {
    readonly flags: string
    readonly madeOn: number
    readonly covered: boolean
    readonly asItReads: boolean
  }
}): boolean =>
  act.command.covered
    ? act.command.asItReads
    : RowState.leavesAsItIs({ row: act.row, flags: act.command.flags, madeOn: act.command.madeOn })

/** What the decision reads for `DecideRow`: the import, and the row the command names. */
type Reads = {
  readonly life: Domain.Decision.Read<typeof Import>
  readonly row: Domain.Decision.Read<typeof Row>
}

/**
 * Decisions recorded by `DecideRow`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<
  Domain.Decision.Recorded<RowDecided.Event> | Domain.Decision.Recorded<ActCounted.Event>
>

/**
 * Refusals returned by `DecideRow`.
 *
 * @category errors
 */
export type Refusal = RowReviewRefusal | DecidedSince | NoLongerThere | PutBackSince

/** What one act on a row is checked against: the row as it is, the command, its sender and the open import. */
type Act = {
  readonly row: RowState.State
  readonly cmd: Command
  readonly actor: Actor
  readonly life: { readonly state: ImportState.Open }
}

/** On a decided row, a covered act from a screen behind its decision: the same press again, or a refusal. */
const coveredBehind = Effect.fnUntraced(function* (
  act: Act & { readonly row: RowState.Decided }
): Effect.fn.Return<boolean, Refusal> {
  const { row, cmd, actor } = act
  // The same press sent again: the row holds this very act already, and it is written once.
  if (row.step === cmd.step && row.by === actor.memberId && row.flags === cmd.flags) {
    return true
  }
  // What the sender saw was taken back and an older decision is there again, or someone decided since.
  if (cmd.saw > row.change) {
    return yield* PutBackSince.make({ by: row.by, change: row.change })
  }
  return yield* DecidedSince.make({ by: row.by, change: row.change })
})

/**
 * A group in force covers the row: what it reads as is the sender's word, so the act is no change only from a screen
 * that has seen the row's decision and the matching now. From one that is behind it is refused and held, not lost as
 * "no change". True when the act is no change.
 */
const coveredAct = Effect.fnUntraced(function* (act: Act): Effect.fn.Return<boolean, Refusal> {
  const { row, cmd, life } = act
  if (RowState.guards.Decided(row)) {
    if (cmd.saw !== row.change) return yield* coveredBehind({ ...act, row })
  } else if (cmd.saw !== 0) {
    return yield* NoLongerThere.make({})
  }
  if (cmd.madeOn !== life.state.matching) return yield* MatchedSince.make({ matching: life.state.matching })
  return cmd.asItReads
})

/**
 * An uncovered act made on an older matching than the import's. The same press sent again after a match landed: the
 * row holds this very act already (this step, from this person, with this text on the matching it was made on). It is
 * answered as the first time, with nothing new, not told it was made on an older matching.
 */
const olderMatching = Effect.fnUntraced(function* (act: Act): Effect.fn.Return<boolean, Refusal> {
  const { row, cmd, actor, life } = act
  if (
    RowState.guards.Decided(row) &&
    row.step === cmd.step &&
    row.by === actor.memberId &&
    RowState.onItsMatching(row) === RowState.onItsMatching(cmd)
  ) {
    return true
  }
  return yield* MatchedSince.make({ matching: life.state.matching })
})

/** On a decided row, an uncovered act from a screen behind its decision: no change, or a refusal. */
const uncoveredBehind = Effect.fnUntraced(function* (
  act: Act & { readonly row: RowState.Decided }
): Effect.fn.Return<boolean, Refusal> {
  const { row, cmd, life } = act
  if (RowState.onItsMatching(row) === RowState.onItsMatching(cmd) && row.change > life.state.lastGroup) return true
  if (cmd.saw > row.change) {
    return yield* PutBackSince.make({ by: row.by, change: row.change })
  }
  return yield* DecidedSince.make({ by: row.by, change: row.change })
})

/**
 * No group covers the row, by its sender's word: what the row's own instance says already, made on the same matching,
 * is no change, whoever decided it. From a screen that has not seen what is there, that holds only while no group was
 * made since: after one, the row may read through the group again (its later decision undone), and the press would
 * put the row's own decision over the group. That one is refused and held. Whatever it decides, an act made on an
 * older matching is refused, and first, so the check is made once for the prover's paths; the same text made on a
 * newer matching than the row's is a change. `saw` is asked once in each case of the row. True when the act is no
 * change.
 */
const uncoveredAct = Effect.fnUntraced(function* (act: Act): Effect.fn.Return<boolean, Refusal> {
  const { row, cmd, life } = act
  if (cmd.madeOn !== life.state.matching) return yield* olderMatching(act)
  if (RowState.guards.Decided(row)) {
    if (cmd.saw !== row.change) return yield* uncoveredBehind({ ...act, row })
    return RowState.onItsMatching(row) === RowState.onItsMatching(cmd)
  }
  if (cmd.saw !== 0) {
    if (cmd.flags === RowState.NO_DECISION && life.state.lastGroup === 0) return true
    return yield* NoLongerThere.make({})
  }
  return cmd.flags === RowState.NO_DECISION
})

/**
 * What `Deciding` decides of `DecideRow`: the events to record on the import and on the row, or a refusal.
 *
 * **Details**
 *
 * It returns no events for an act it answers as no change, a copy of a press the row holds already among them,
 * whatever landed on the import between the two sendings. A recorded act is written on both with the import's next
 * change number. An act that would be recorded is refused `NotPermitted` when an agent whose `maxRole` is viewer sends
 * it, whatever the role of the person it acts for.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record a keep on an untouched row)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Review/commands/DecideRow.command"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import { noUndo } from "@inventory/catalog-domain/Row/values/Undone.value"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const lifeStream = `Life/${importId}`
   * const life = { id: importId, stream: lifeStream, state: before, version: 1,
   *   record: <E>(event: E) => Decision.recorded(lifeStream, event)
   * }
   * const rowId = RowId.make("row-2")
   * const rowStream = `Row/${rowId}`
   * const row = { id: rowId, stream: rowStream, state: RowState.Untouched.make({ undone: noUndo }), version: 0,
   *   record: <E>(event: E) => Decision.recorded(rowStream, event)
   * }
   * const command = Command.make({ importId, row: rowId, step: "s-1", sawGroup: 0, covered: false, opening: 0, asItReads: false, saw: 0, sawUndone: 0, flags: '{"kept":true}', madeOn: 0, label: "Keep" })
   * const after = decide(command)({ life, row }).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.event._tag // => "RowDecided"
   * after[1]?.event._tag // => "ActCounted"
   * ```
   */
  (cmd: Command): (self: Reads) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record a keep on an untouched row)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Review/commands/DecideRow.command"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import { noUndo } from "@inventory/catalog-domain/Row/values/Undone.value"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const lifeStream = `Life/${importId}`
   * const life = { id: importId, stream: lifeStream, state: before, version: 1,
   *   record: <E>(event: E) => Decision.recorded(lifeStream, event)
   * }
   * const rowId = RowId.make("row-2")
   * const rowStream = `Row/${rowId}`
   * const row = { id: rowId, stream: rowStream, state: RowState.Untouched.make({ undone: noUndo }), version: 0,
   *   record: <E>(event: E) => Decision.recorded(rowStream, event)
   * }
   * const command = Command.make({ importId, row: rowId, step: "s-1", sawGroup: 0, covered: false, opening: 0, asItReads: false, saw: 0, sawUndone: 0, flags: '{"kept":true}', madeOn: 0, label: "Keep" })
   * const after = decide({ life, row }, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.event._tag // => "RowDecided"
   * after[1]?.event._tag // => "ActCounted"
   * ```
   */
  (self: Reads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("Deciding.decide")(function* (
    { life: read, row }: Reads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    // The same press sent again: the row holds this very act already, and it is written once. Its sender is answered as
    // the first time, with nothing new, whatever landed on the import between the two sendings: a confirm and a
    // reopening, or an act on a group, which the copy cannot have seen. `openRowReview` asks it inside each refusal, so
    // that its comparisons are not taken on every way through this `decide` by the prover.
    const sentAgain = (by: string) =>
      RowState.holdsThisAct({ row: row.state, step: cmd.step, by, flags: cmd.flags, madeOn: cmd.madeOn })
    const opened = yield* openRowReview({ read, row, cmd }, sentAgain)
    if (O.isNone(opened)) return []
    const { actor, life } = opened.value
    // `covered` is asked once, and each side makes its own checks: the prover takes both sides of every question it
    // cannot settle, each time it is asked, and with `covered` asked again after the checks the relation of a row
    // to its import's organization is past 4,096 paths and no longer proved.
    const noChange = cmd.covered
      ? yield* coveredAct({ row: row.state, cmd, actor, life })
      : yield* uncoveredAct({ row: row.state, cmd, actor, life })
    if (noChange) return []
    // An undo landed on the row that the sender's screen has not received. After an undo the row holds exactly what
    // it held before the decision taken back, so a press drawn before it (a late copy of the very press that was
    // taken back, too) names what the row holds and would be written again. It is refused and held.
    if (cmd.sawUndone !== row.state.undone.change) {
      return yield* UndoneSince.make({ by: row.state.undone.by, change: row.state.undone.change })
    }
    // An agent decides a row only as far as its own cap allows, whatever the role of the person it acts for. It is asked
    // last, of an act that would be recorded: the prover takes every way an agent may be there, and asked first that
    // would multiply every refusal above too.
    if (O.isSome(actor.agent) && actor.agent.value.maxRole === "viewer") {
      return yield* NotPermitted.make({ required: "editor" })
    }
    const change = life.state.changes + 1
    return [
      row.record(
        RowDecided.Event.make({
          importId: cmd.importId,
          organizationId: life.state.organizationId,
          change,
          by: actor.memberId,
          step: cmd.step,
          flags: cmd.flags,
          madeOn: cmd.madeOn,
          label: cmd.label
        })
      ),
      life.record(
        ActCounted.Event.make({
          change,
          step: cmd.step,
          row: cmd.row,
          label: cmd.label,
          notice: cmd.notice,
          holds: O.some(change),
          by: actor.memberId,
          actor: actor.memberId,
          actorName: O.some(actor.name),
          redoes: cmd.redoes,
          flags: cmd.flags,
          madeOn: cmd.madeOn
        })
      )
    ]
  })
)

/**
 * What `Deciding` answers of `DecideRow`, from what it recorded: the change the import counted, or 0 when it recorded
 * nothing.
 *
 * **Details**
 *
 * A client's receipt holds no events, and names every instance the decision read whether or not it recorded on it,
 * so this is the one place a sender reads that nothing was recorded.
 *
 * @category getters
 */
export const reply = replyToRow
