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
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Tuple from "effect/Tuple"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { decisionOf, nothingDecided } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { MatchedSince, ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import { GroupedAfter, UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { RequestId } from "@inventory/kernel/Ids"

import { QueuedCommand, QueuedReviewAct } from "./QueuedReviewAct.schema.ts"
import { Outcome } from "./reviewActOutcome.ts"
import { decodeGroupRows, importActs } from "./reviewHistoryAct.ts"
import type { ReviewRead as Review } from "./reviewPressAct.ts"
import { coveredAfter, matchingOf, undoneAt } from "./reviewPressAct.ts"
import type { QueuedActRefused } from "./sendQueuedReviewAct.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>
type ListError = Effect.Error<ReturnType<Client["ImportActs"]["list"]>>

const isRow = QueuedCommand.guards.DecideRow
const isUndoRow = QueuedCommand.guards.UndoRowStep
const isUndoGroup = QueuedCommand.guards.UndoGroup
const isRowCommand = QueuedCommand.isAnyOf(["DecideRow", "UndoRowStep"])
const isGroupCount = S.is(GroupCounted.Event)
const isGroupDecision = S.is(GroupDecided.Event)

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
    UndoRowStep.Command.make({
      ...command,
      madeOn: matchingOf(read),
      sawUndone: undoneAt(read, command.row),
      covered: coveredAfter(read, command.row, command.undo)
    })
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
        const decisions = isGroupDecision(event) ? HashMap.set(seen.decisions, event.change, event) : seen.decisions
        if (!isGroupCount(event)) return { ...seen, decisions }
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

/** What a retry does with a held act. */
export const RetryKind = LiteralKit(["hold", "drop", "send"]).annotate({
  description: "Keep the act held, drop it, or send it again"
})
export type RetryKind = typeof RetryKind.Type
export declare namespace RetryKind {
  export type Encoded = "hold" | "drop" | "send"
}

/** The newer read does not yet say what happened to the act's targets: it stays held. */
export class RetryHold extends S.Opaque<RetryHold, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RetryKind.Enum.hold) }).annotate({ description: "The act stays held" })
) {}
export declare namespace RetryHold {
  export interface Encoded {
    readonly kind: "hold"
  }
}

/** The act was superseded: it leaves the queue. */
export class RetryDrop extends S.Opaque<RetryDrop, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RetryKind.Enum.drop) }).annotate({
    description: "The act was superseded and leaves the queue"
  })
) {}
export declare namespace RetryDrop {
  export interface Encoded {
    readonly kind: "drop"
  }
}

/** A command that can be sent against the newer read, in the act's place. */
export class RetrySend extends S.Opaque<RetrySend, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(RetryKind.Enum.send),
    act: QueuedReviewAct
  }).annotate({ description: "A command to send against the newer read" })
) {}
export declare namespace RetrySend {
  export interface Encoded {
    readonly kind: "send"
    readonly act: QueuedReviewAct.Encoded
  }
}

/** An unchanged hold, a superseded act, or a command that can be sent against the new read. */
export const Retry = RetryKind.mapMembers(() => Tuple.make(RetryHold, RetryDrop, RetrySend)).pipe(
  S.annotate({ description: "What a retry does with a held act" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `Retry`. */
export type Retry = typeof Retry.Type
export declare namespace Retry {
  export type Encoded = RetryHold.Encoded | RetryDrop.Encoded | RetrySend.Encoded
}

const hold: Retry = RetryHold.make({})
const drop: Retry = RetryDrop.make({})
const send = (act: QueuedReviewAct): Retry => RetrySend.make({ act })

/** Retry only once the model's newer read establishes what happened to the original command's targets. */
export const retryQueuedReviewAct = Effect.fnUntraced(function* ({
  client,
  act,
  refusal,
  read
}: {
  readonly client: Client
  readonly act: QueuedReviewAct
  readonly refusal: QueuedActRefused
  readonly read: Review
}): Effect.fn.Return<Retry, ListError | S.SchemaError> {
  const { command } = act
  const { rejection, outcome } = refusal
  if (command.opening !== read.opening) return drop
  if (Outcome.is.ByTheGroupsRows(outcome) && isRowCommand(command)) {
    const touched = yield* groupsAfter({ client, command, read })
    if (O.isNone(touched) || A.contains(touched.value, command.row)) return hold
    const resent = isRow(command)
      ? withCommand(DecideRow.Command.make({ ...command, sawGroup: read.lastGroup }))
      : withCommand(UndoRowStep.Command.make({ ...command, sawGroup: read.lastGroup }))
    return send(resent)
  }
  if (Outcome.is.HeldThenSentAgain(outcome) && isUndoRow(command)) {
    if (S.is(UndoneSince)(rejection) && !O.contains(R.get(read.undone, command.row), rejection.change)) return hold
    if (S.is(MatchedSince)(rejection) && matchingOf(read) < rejection.matching) return hold
    return send(redoRowUndo({ command, read }))
  }
  if (Outcome.is.HeldThenSentAgain(outcome) && isUndoGroup(command) && S.is(ReviewMovedOn)(rejection)) {
    if (read.place.change < rejection.last) return hold
    return send(withCommand(UndoGroup.Command.make({ ...command, seen: read.place.change })))
  }
  if (Outcome.is.StaysUntil(outcome) && S.is(GroupedAfter)(rejection)) {
    if (read.place.change < rejection.last || A.some(read.groups, (group) => group.change === rejection.last))
      return hold
    if (isUndoRow(command)) return send(redoRowUndo({ command, read }))
    if (isUndoGroup(command)) {
      return send(withCommand(UndoGroup.Command.make({ ...command, seen: read.place.change })))
    }
  }
  if (Outcome.is.SentAgainWithout(outcome) && isRow(command) && S.is(MatchedSince)(rejection)) {
    if (matchingOf(read) < rejection.matching) return hold
    const before = A.findFirst(read.columnsAt, (at) => at.matching === command.madeOn)
    if (O.isNone(before)) return hold
    const later = A.filter(read.columnsAt, (at) => at.matching > command.madeOn)
    const moved = A.filter(fields, (field) =>
      A.some(later, (at) => !Eq.equals(before.value.columns[field], at.columns[field]))
    )
    const old = yield* S.decodeEffect(FlagsText)(command.flags)
    const parts = A.filter(read.takenBack, (part) => part.rowId === command.row && part.matching > command.madeOn)
    const skuMoved = A.contains(moved, "sku")
    const stripped = decisionOf({
      accepted: A.filter(old.accepted, (field) => !A.contains(moved, field)),
      reverted: A.filter(old.reverted, (field) => !A.contains(moved, field)),
      edits: old.edits,
      stored:
        skuMoved || A.some(parts, (part) => TakenBackKind.is.stored(part.kind)) ? nothingDecided.stored : old.stored,
      place: skuMoved && RowPlace.guards.kept(old.place) ? nothingDecided.place : old.place
    })
    if (S.toEquivalence(FlagsText)(stripped, nothingDecided)) return drop
    const flags = yield* S.encodeEffect(FlagsText)(stripped)
    return send(withCommand(DecideRow.Command.make({ ...command, flags, madeOn: matchingOf(read) })))
  }
  return hold
})
