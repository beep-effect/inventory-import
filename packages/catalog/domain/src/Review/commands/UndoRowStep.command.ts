/**
 * One command of the review: the rejections only it returns, what its decision decides of it, and what it answers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { Import } from "../../Import/Import.aggregate.ts"
import { ConfirmedSince, ImportNotFound, MatchedSince, NotOpen, NotPermitted } from "../../Import/Import.rejection.ts"
import type * as ImportState from "../../Import/Import.state.ts"
import * as ActCounted from "../../Import/events/ActCounted.event.ts"
import { Row } from "../../Row/Row.aggregate.ts"
import * as RowState from "../../Row/Row.state.ts"
import * as StepUndone from "../../Row/events/StepUndone.event.ts"
import { $I } from "../../internal/identity.ts"
import { rejectionUnion } from "../../internal/rejectionUnion.ts"
import { Below, CUT } from "../../values/Below.value.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { UNDO_LABEL } from "../../values/Label.value.ts"
import { Level, letGo, noLevel, seal, sizesAreTrue } from "../../values/Level.value.ts"
import { RowKey } from "../../values/RowKey.id.ts"
import { Step } from "../../values/Step.value.ts"
import type { RowReviewRefusal } from "../Review.rejection.ts"
import {
  DecidedBeforeTheConfirm,
  GroupedAfter,
  GroupedSince,
  NotYourStep,
  UndoneSince,
  openReview,
  openRowReview
} from "../Review.rejection.ts"
import { replyToRow } from "../ReviewReply.rules.ts"
import { noActionNotice } from "../values/ActionNotice.value.ts"

/**
 * The level brought to go under the decision put back is not the one recorded
 *
 * **Details**
 *
 * The level brought is taken only when its sizes are true and it seals, with the `below` brought under it, to exactly
 * the text the row holds.
 *
 * @category errors
 */
export class NotWhatWasUnder extends Domain.Rejection(
  "NotWhatWasUnder",
  {},
  $I.named("NotWhatWasUnder", {
    description: "The level brought to go under the decision put back is not the one recorded"
  })
) {
  static readonly is = S.is(this)
}

/**
 * The decisions below this one are no longer kept
 *
 * **Details**
 *
 * The level under the row's decision is one that was let go (`letGo`): the history past `MOST_BELOW` characters was
 * cut, and an undo stops there.
 *
 * @category errors
 */
export class HistoryEnds extends Domain.Rejection(
  "HistoryEnds",
  {},
  $I.named("HistoryEnds", { description: "The decisions below this one are no longer kept" })
) {
  static readonly is = S.is(this)
}

/**
 * Take back the sender's own decision on one row, bringing the level it uncovers
 *
 * **Details**
 *
 * `undo` is the change taken back; `step` is this act's own; `sawGroup` is the import's last act on a group as the
 * sender's screen has it; `covered` says a group in force, decided after the decision taken back, covers the row (the
 * sender's word, from a screen that has every group act: `sawGroup`); `madeOn` is the import's matching the undo was
 * pressed on; `sawUndone` is the change the row's last undo took back, as the sender's screen has it, or 0 for none;
 * `next`, with `below` under it, goes under the decision put back.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
 */
export class Command extends Domain.Command(
  "UndoRowStep",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      row: RowKey,
      undo: Change,
      step: Step,
      sawGroup: Change,
      covered: S.Boolean,
      madeOn: S.Int,
      sawUndone: Change,
      opening: S.Int,
      next: Level,
      below: Below
    },
    events: [StepUndone.Event, ActCounted.Event],
    rejects: [
      NotPermitted,
      ImportNotFound,
      NotOpen,
      ConfirmedSince,
      GroupedSince,
      NotYourStep,
      UndoneSince,
      MatchedSince,
      GroupedAfter,
      DecidedBeforeTheConfirm,
      HistoryEnds,
      NotWhatWasUnder
    ],
    reply: {
      change: Change.pipe(
        S.annotateKey({ description: "The change that recorded the undo, or 0 when nothing was recorded" })
      )
    }
  },
  $I.named("UndoRowStep", {
    description: "Take back the sender's own decision on one row, bringing the level it uncovers"
  })
) {
  /** The rejection schemas this command declares, checked together at its caller. */
  static readonly Rejection = rejectionUnion(this.rejects)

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
    readonly _tag: "UndoRowStep"
    readonly importId: ImportKey.Encoded
    readonly row: RowKey.Encoded
    readonly undo: Change.Encoded
    readonly step: Step.Encoded
    readonly sawGroup: Change.Encoded
    readonly covered: boolean
    readonly madeOn: number
    readonly sawUndone: Change.Encoded
    readonly opening: number
    readonly next: Level.Encoded
    readonly below: Below.Encoded
  }
}

/** What the decision reads for `UndoRowStep`: the import, and the row the command names. */
type Reads = {
  readonly life: Domain.Decision.Read<typeof Import>
  readonly row: Domain.Decision.Read<typeof Row>
}

/**
 * Decisions recorded by `UndoRowStep`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<
  Domain.Decision.Recorded<StepUndone.Event> | Domain.Decision.Recorded<ActCounted.Event>
>

/**
 * Refusals returned by `UndoRowStep`.
 *
 * @category errors
 */
export type Refusal =
  | RowReviewRefusal
  | DecidedBeforeTheConfirm
  | GroupedAfter
  | HistoryEnds
  | NotWhatWasUnder
  | NotYourStep

/**
 * The decided row an undo takes back, as its sender's screen must have it: no undo landed on it unseen, the matching
 * now, no group in force over it, decided after the standing confirm, and with a history to put back.
 */
const requireCurrent = Effect.fnUntraced(function* (act: {
  readonly row: RowState.Decided
  readonly cmd: Command
  readonly life: { readonly state: ImportState.Open }
}): Effect.fn.Return<void, UndoneSince | MatchedSince | GroupedAfter | DecidedBeforeTheConfirm | HistoryEnds> {
  const { row, cmd, life } = act
  // An undo landed on the row that the sender's screen has not received: another person decided over the sender's
  // decision and took that back, so the row holds the sender's decision again, as the screen that is behind shows it.
  // The press names what the row holds and would be applied from a screen that has neither act. It is refused with
  // who took that undo and of which change, and held, as a row's act is.
  if (cmd.sawUndone !== row.undone.change) {
    return yield* UndoneSince.make({ by: row.undone.by, change: row.undone.change })
  }
  // An undo puts back the decision under the one taken back, another person's included, on the matching that one
  // was made on. Pressed on a screen that has not received a match, it is refused and held as a row's act is.
  if (cmd.madeOn !== life.state.matching) return yield* MatchedSince.make({ matching: life.state.matching })
  // A group in force was decided after this decision and covers the row: it was drawn on a screen that had the
  // decision, as a later group was on one that had an earlier group. Refused and shown; once the group is taken back,
  // the decision can be.
  if (cmd.covered) return yield* GroupedAfter.make({ last: life.state.topGroup })
  // What a standing confirm wrote is taken back with the import, not here.
  if (row.change <= life.state.confirmedAt) return yield* DecidedBeforeTheConfirm.make({})
  if (row.under.change < 0) return yield* HistoryEnds.make({})
})

/**
 * Whether a level was kept under the decision an undo puts back. What goes under it must be what was under it, to the
 * letter; nothing, when nothing was, and a level let go when the rest was let go. Refuses `NotWhatWasUnder` otherwise.
 */
const keptUnder = Effect.fnUntraced(function* (act: {
  readonly row: RowState.Decided
  readonly cmd: Command
}): Effect.fn.Return<boolean, NotWhatWasUnder> {
  const { row, cmd } = act
  const kept = Str.isNonEmpty(row.below) && row.below !== CUT
  if (kept && (!sizesAreTrue(cmd.next) || seal({ level: cmd.next, below: cmd.below }) !== row.below)) {
    return yield* NotWhatWasUnder.make({})
  }
  return kept
})

/**
 * What goes under the decision an undo puts back: the level and text it brings when one was kept, else no level, or a
 * level let go when the rest was let go.
 */
const levelUnder = (act: { readonly kept: boolean; readonly row: RowState.Decided; readonly cmd: Command }) => {
  const { kept, row, cmd } = act
  const next = kept ? cmd.next : row.below === CUT ? letGo : noLevel
  return { next, below: kept ? cmd.below : "" }
}

/**
 * What `Undoing` decides of `UndoRowStep`: the events to record on the import and on the row, or a refusal.
 *
 * **Details**
 *
 * A copy of an undo the row took already returns no events. The level put under the decision put back is the one the
 * command brings only when the row kept a history below; otherwise it is `noLevel`, or `letGo` when the history was
 * cut. The import's event says what the row holds afterwards and whose it is.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Refuse undo for a row with no decision)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import { noUndo } from "@inventory/catalog-domain/Row/values/Undone.value"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import { noLevel } from "@inventory/catalog-domain/values/Level.value"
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
   * const command = Command.make({ importId, row: rowId, step: "s-1", sawGroup: 0, covered: false, opening: 0, undo: 1, madeOn: 0, sawUndone: 0, next: noLevel, below: "" })
   * const after = decide(command)({ life, row }).pipe(Effect.flip, Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after._tag // => "NotYourStep"
   * ```
   */
  (cmd: Command): (self: Reads) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Refuse undo for a row with no decision)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import { noUndo } from "@inventory/catalog-domain/Row/values/Undone.value"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import { noLevel } from "@inventory/catalog-domain/values/Level.value"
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
   * const command = Command.make({ importId, row: rowId, step: "s-1", sawGroup: 0, covered: false, opening: 0, undo: 1, madeOn: 0, sawUndone: 0, next: noLevel, below: "" })
   * const after = decide({ life, row }, command).pipe(Effect.flip, Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after._tag // => "NotYourStep"
   * ```
   */
  (self: Reads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("Undoing.decide")(function* (
    { life: read, row }: Reads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    // The same undo sent again: the row took this very act already (this change, in this step, from this person), and
    // it is written once. Its sender is answered as the first time, with nothing new, whatever was decided on the row
    // since, and whatever landed on the import between the two sendings: a confirm and a reopening, or an act on a
    // group, which the copy cannot have seen. It is asked inside each refusal, and worked out there (`openRowReview`
    // asks it inside its two): worked out once before them, its three comparisons multiply every way through this
    // `decide` for the prover (814 paths then, where this form had 362; 364 now). The row keeps its last undo only: a
    // copy that arrives after another undo on the same row is not known, and is refused as not its sender's step.
    const sentAgain = (by: string) => RowState.tookThisUndo({ row: row.state, undo: cmd.undo, step: cmd.step, by })
    const review = yield* openReview(read)
    const opened = yield* openRowReview({ opened: review, row, cmd }, sentAgain)
    if (O.isNone(opened)) return []
    const { actor, life } = opened.value
    const holdsStep = RowState.guards.Decided(row.state) && row.state.change === cmd.undo
    if (!holdsStep || row.state.by !== actor.memberId) {
      if (sentAgain(actor.memberId)) return []
      return yield* NotYourStep.make({ otherAuthor: holdsStep })
    }
    yield* requireCurrent({ row: row.state, cmd, life })
    const kept = yield* keptUnder({ row: row.state, cmd })
    const { next, below } = levelUnder({ kept, row: row.state, cmd })
    const under = row.state.under
    return [
      row.record(
        StepUndone.Event.make({
          next,
          below,
          undo: cmd.undo,
          step: cmd.step,
          by: actor.memberId
        })
      ),
      life.record(
        ActCounted.Event.make({
          change: life.state.changes + 1,
          step: cmd.step,
          row: cmd.row,
          label: UNDO_LABEL,
          notice: noActionNotice,
          // Only a positive change names a decision the row can hold.
          holds: under.change > 0 ? O.some(under.change) : O.none(),
          by: under.by,
          actor: actor.memberId,
          actorName: O.some(actor.name),
          flags: under.flags,
          madeOn: under.madeOn,
          redoes: O.none()
        })
      )
    ]
  })
)

/**
 * What `Undoing` answers of `UndoRowStep`, from what it recorded: the change the import counted, or 0 when it recorded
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
