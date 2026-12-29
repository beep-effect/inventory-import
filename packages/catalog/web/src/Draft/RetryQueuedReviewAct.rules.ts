/**
 * Reconsider a refused act from the newer picture that the review actually read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { coveredAfter, matchingOf, undoneAt } from "@inventory/catalog-domain/Delivery/ReviewBasis.rules"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { MatchedSince, ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import { GroupedAfter, UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { RequestId } from "@inventory/kernel/Ids"

import { decodeGroupRows, importActs } from "./ReviewHistoryAct.rules.ts"
import type { ReviewRead as Review } from "./ReviewPressAct.rules.ts"
import { QueuedActRefused } from "./SendQueuedReviewAct.rules.ts"
import { Outcome } from "./values/Outcome.value.ts"
import { QueuedCommand } from "./values/QueuedCommand.value.ts"
import { QueuedReviewAct } from "./values/QueuedReviewAct.value.ts"
import { Retry, RetryDrop, RetryHold, RetrySend } from "./values/Retry.value.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>
type ListError = Effect.Error<ReturnType<Client["ImportActs"]["list"]>>

const isRow = QueuedCommand.guards.DecideRow
const isUndoRow = QueuedCommand.guards.UndoRowStep
const isUndoGroup = QueuedCommand.guards.UndoGroup
const isRowCommand = QueuedCommand.isAnyOf(["DecideRow", "UndoRowStep"])

const withCommand = (command: QueuedReviewAct["command"]): QueuedReviewAct =>
  QueuedReviewAct.make({ commandId: RequestId.make(SecureRandom.uuidV4Unsafe()), command })

const redoRowUndo = ({
  command,
  read
}: {
  readonly command: UndoRowStep.Command
  readonly read: Review
}): QueuedReviewAct =>
  withCommand(
    UndoRowStep.Command.make(
      Struct.assign(command, {
        madeOn: matchingOf(read),
        sawUndone: undoneAt(read, command.row),
        covered: coveredAfter(read, command.row, command.undo)
      })
    )
  )

const groupsAfter = Effect.fnUntraced(function* ({
  client,
  command,
  read
}: {
  readonly client: Client
  readonly command: DecideRow.Command | UndoRowStep.Command
  readonly read: Review
}): Effect.fn.Return<O.Option<ReadonlyArray<string>>, ListError | S.SchemaError> {
  if (read.lastGroup <= command.sawGroup) return O.none()
  const { changes, decisions, last } = yield* importActs({
    client,
    importId: command.importId,
    where: { change: { lte: read.lastGroup } }
  }).pipe(
    Stream.runFold(
      () => ({
        changes: A.empty<number>(),
        decisions: HashMap.empty<number, GroupDecided.Event>(),
        last: 0,
        top: 0
      }),
      (seen, event) => {
        const decisions = GroupDecided.Event.is(event)
          ? HashMap.set(seen.decisions, event.change, event)
          : seen.decisions
        if (!GroupCounted.Event.is(event)) return { ...seen, decisions }
        return {
          changes:
            event.change > command.sawGroup
              ? A.append(seen.changes, event.top === event.change ? event.change : seen.top)
              : seen.changes,
          decisions,
          last: event.change,
          top: event.top
        }
      }
    )
  )
  if (last !== read.lastGroup || A.contains(changes, 0)) return O.none()

  const found = A.map(A.dedupe(changes), (change) => HashMap.get(decisions, change))
  // The rows of each group up to the first one that is not there: one missing gives none, after the rows before it.
  const there = A.getSomes(A.takeWhile(found, O.isSome))
  const rows = yield* Effect.forEach(there, (decision) => decodeGroupRows(decision.rows), {
    concurrency: 1
  })
  return there.length < found.length ? O.none() : O.some(A.flatten(A.flatten(rows)))
})

const hold: Retry = RetryHold.make({})
const drop: Retry = RetryDrop.make({})
const send = (act: QueuedReviewAct): Retry => RetrySend.make({ act })

/** A refused act, why it was refused, and the newer read of the review it is reconsidered from. */
interface RetryInput {
  readonly client: Client
  readonly act: QueuedReviewAct
  readonly refusal: QueuedActRefused
  readonly read: Review
}

type RetryError = ListError | S.SchemaError

const redoGroupUndo = ({ command, read }: { readonly command: UndoGroup.Command; readonly read: Review }): Retry =>
  send(withCommand(UndoGroup.Command.make(Struct.assign(command, { seen: read.place.change }))))

/** A row act refused for a group's rows: sent again once the groups made since are known and none holds its row. */
const afterGroups = Effect.fnUntraced(function* ({
  client,
  act: { command },
  read
}: RetryInput): Effect.fn.Return<Retry, RetryError> {
  if (!isRowCommand(command)) return hold
  const touched = yield* groupsAfter({ client, command, read })
  if (O.isNone(touched) || A.contains(touched.value, command.row)) return hold
  const resent = isRow(command)
    ? withCommand(DecideRow.Command.make({ ...command, sawGroup: read.lastGroup }))
    : withCommand(UndoRowStep.Command.make({ ...command, sawGroup: read.lastGroup }))
  return send(resent)
})

/** An undo of a row's step held for an undo or a match the read has not caught up with yet. */
const afterHeldRowUndo = ({
  command,
  refusal: { rejection },
  read
}: RetryInput & { readonly command: UndoRowStep.Command }): Retry => {
  if (UndoneSince.is(rejection) && !O.contains(R.get(read.undone, command.row), rejection.change)) return hold
  if (MatchedSince.is(rejection) && matchingOf(read) < rejection.matching) return hold
  return send(redoRowUndo({ command, read }))
}

/** An undo held and then sent again: a row's step once the read has what refused it, a group's once the review moved. */
const afterHeld = (input: RetryInput): Retry => {
  const { command } = input.act
  const { rejection } = input.refusal
  if (isUndoRow(command)) return afterHeldRowUndo({ ...input, command })
  if (!isUndoGroup(command) || !ReviewMovedOn.is(rejection)) return hold
  return input.read.place.change < rejection.last ? hold : redoGroupUndo({ command, read: input.read })
}

/** An undo that stays until the group made after it is in the read and has gone from it. */
const afterGrouped = ({ act: { command }, refusal: { rejection }, read }: RetryInput): Retry => {
  if (!GroupedAfter.is(rejection)) return hold
  if (read.place.change < rejection.last || A.some(read.groups, (group) => group.change === rejection.last)) return hold
  if (isUndoRow(command)) return send(redoRowUndo({ command, read }))
  return isUndoGroup(command) ? redoGroupUndo({ command, read }) : hold
}

/** The fields whose matched column changed after the matching a decision was made on, once that matching is read. */
const movedSince = ({
  read,
  command
}: {
  readonly read: Review
  readonly command: DecideRow.Command
}): O.Option<ReadonlyArray<Field>> =>
  O.map(
    A.findFirst(read.columnsAt, (at) => at.matching === command.madeOn),
    (before) => {
      const later = A.filter(read.columnsAt, (at) => at.matching > command.madeOn)
      return A.filter(fields, (field) => A.some(later, (at) => !Eq.equals(before.columns[field], at.columns[field])))
    }
  )

/** A decision without what a rematch moved: the moved fields' acts, and the stored item or kept place they settled. */
const withoutMoved = ({
  old,
  moved,
  storedTakenBack
}: {
  readonly old: RowDecision
  readonly moved: ReadonlyArray<Field>
  readonly storedTakenBack: boolean
}): RowDecision => {
  const skuMoved = A.contains(moved, "sku")
  return RowDecision.fromParts({
    accepted: A.filter(old.accepted, (field) => !A.contains(moved, field)),
    reverted: A.filter(old.reverted, (field) => !A.contains(moved, field)),
    edits: old.edits,
    stored: skuMoved || storedTakenBack ? RowDecision.empty.stored : old.stored,
    place: skuMoved && RowPlace.guards.Kept(old.place) ? RowDecision.empty.place : old.place
  })
}

/**
 * What is left of an unsaved row decision on the matching the review reads now, or none when nothing of it is.
 *
 * **Details**
 *
 * A part made for a column that was matched again was made for another value, so it is not left. The choice between the
 * file and the stored item compares the whole row, so any column matched again takes it. None is also the answer while
 * the review does not hold the matching the decision was made on, as nothing then says what moved.
 *
 * @category getters
 */
export const leftOnMatching = ({
  command,
  decision,
  read
}: {
  readonly command: DecideRow.Command
  readonly decision: RowDecision
  readonly read: Review
}): O.Option<RowDecision> => {
  if (command.madeOn === matchingOf(read)) return O.some(decision)
  return movedSince({ read, command }).pipe(
    O.map((moved) => withoutMoved({ old: decision, moved, storedTakenBack: A.isReadonlyArrayNonEmpty(moved) })),
    O.filter((left) => FlagsText.equivalence(left, decision) || !FlagsText.equivalence(left, RowDecision.empty))
  )
}

/** A decision refused for a newer matching: sent again on it without the fields the rematch moved, or dropped. */
const afterRematch = Effect.fnUntraced(function* ({
  act: { command },
  refusal: { rejection },
  read
}: RetryInput): Effect.fn.Return<Retry, S.SchemaError> {
  if (!isRow(command) || !MatchedSince.is(rejection) || matchingOf(read) < rejection.matching) return hold
  const moved = movedSince({ read, command })
  if (O.isNone(moved)) return hold
  const old = yield* FlagsText.decodeEffect(command.flags)
  const stripped = withoutMoved({
    old,
    moved: moved.value,
    storedTakenBack: A.some(
      read.takenBack,
      (part) => part.rowId === command.row && part.matching > command.madeOn && TakenBackKind.is.Stored(part.kind)
    )
  })
  if (FlagsText.equivalence(stripped, RowDecision.empty)) return drop
  const flags = yield* FlagsText.encodeEffect(stripped)
  return send(withCommand(DecideRow.Command.make({ ...command, flags, madeOn: matchingOf(read) })))
})

/** What each outcome of a refusal does with the act. */
const retryFor = (input: RetryInput): Effect.Effect<Retry, RetryError> => {
  const { outcome } = input.refusal
  if (Outcome.is.ByTheGroupsRows(outcome)) return afterGroups(input)
  if (Outcome.is.HeldThenSentAgain(outcome)) return Effect.succeed(afterHeld(input))
  if (Outcome.is.StaysUntil(outcome)) return Effect.succeed(afterGrouped(input))
  if (Outcome.is.SentAgainWithout(outcome)) return afterRematch(input)
  return Effect.succeed(hold)
}

/**
 * Retry only once the model's newer read establishes what happened to the original command's targets.
 *
 * @category programs
 */
export const retryQueuedReviewAct = (input: RetryInput): Effect.Effect<Retry, RetryError> =>
  input.act.command.opening === input.read.opening ? retryFor(input) : Effect.succeed(drop)

/**
 * Reconsider a rematch refusal immediately, even if the screen already received the new matching.
 *
 * @category programs
 */
export const retryAfterRematch = ({
  client,
  act,
  failure
}: {
  readonly client: Client
  readonly act: QueuedReviewAct
  readonly failure: O.Option<unknown>
}): Effect.Effect<Retry> => {
  const refused = O.filter(failure, QueuedActRefused.is)
  if (O.isNone(refused) || !Outcome.is.SentAgainWithout(refused.value.outcome)) return Effect.succeed(hold)
  return client.ImportReview({ importId: act.command.importId }).pipe(
    Effect.flatMap((read) => retryQueuedReviewAct({ client, act, refusal: refused.value, read })),
    // A failed read leaves the original command and refusal available to the next Open or Retry.
    Effect.orElseSucceed(() => hold)
  )
}
