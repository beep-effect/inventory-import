/**
 * Reconsider a refused act from the newer picture that the review actually read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { decisionOf, nothingDecided } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { MatchedSince, ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import { GroupedAfter, UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { RequestId } from "@inventory/kernel/Ids"

import { QueuedReviewAct } from "./QueuedReviewAct.schema.ts"
import type { QueuedActRefused } from "./sendQueuedReviewAct.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>
type Review = Effect.Success<ReturnType<Client["ImportReview"]>>
type ListError = Effect.Error<ReturnType<Client["ImportActs"]["list"]>>

const isRow = S.is(DecideRow.Command)
const isUndoRow = S.is(UndoRowStep.Command)
const isUndoGroup = S.is(UndoGroup.Command)
const isGroupCount = S.is(GroupCounted.Event)
const isGroupDecision = S.is(GroupDecided.Event)

const withCommand = (command: QueuedReviewAct["command"]): QueuedReviewAct =>
  QueuedReviewAct.make({ commandId: RequestId.make(SecureRandom.uuidV4Unsafe()), command })

const matchingOf = (read: Review): number =>
  O.match(A.last(read.columnsAt), { onNone: () => 0, onSome: ({ matching }) => matching })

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
      sawUndone: O.match(R.get(read.undone, command.row), { onNone: () => 0, onSome: (change) => change }),
      covered: A.some(
        read.groups,
        (group) => group.change > command.undo && A.some(group.parts, (part) => A.contains(part.rows, command.row))
      )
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
  const changes: Array<number> = []
  const decisions = MutableHashMap.empty<number, GroupDecided.Event>()
  let last = 0
  let top = 0
  let after = O.none<number>()
  do {
    const page: Effect.Success<ReturnType<Client["ImportActs"]["list"]>> = yield* client.ImportActs.list(
      command.importId,
      {
        where: { change: { lte: read.lastGroup } },
        ...O.match(after, { onNone: () => ({}), onSome: (after) => ({ after }) })
      }
    )
    for (const { event } of page.entries) {
      if (isGroupDecision(event)) MutableHashMap.set(decisions, event.change, event)
      if (!isGroupCount(event)) continue
      if (event.change > command.sawGroup) changes.push(event.top === event.change ? event.change : top)
      top = event.top
      last = event.change
    }
    after = O.fromNullOr(page.cursor)
  } while (O.isSome(after))
  if (last !== read.lastGroup || A.contains(changes, 0)) return O.none()

  const groupRows: Array<string> = []
  for (const change of A.dedupe(changes)) {
    const decision = MutableHashMap.get(decisions, change)
    if (O.isNone(decision)) return O.none()
    const rows = yield* S.decodeEffect(GroupRows)(decision.value.rows)
    for (const part of rows) groupRows.push(...part)
  }
  return O.some(groupRows)
})

/** An unchanged hold, a superseded act, or a command that can be sent against the new read. */
export type Retry =
  | { readonly kind: "hold" }
  | { readonly kind: "drop" }
  | { readonly kind: "send"; readonly act: QueuedReviewAct }

const hold: Retry = { kind: "hold" }
const drop: Retry = { kind: "drop" }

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
  if (outcome === "ByTheGroupsRows" && (isRow(command) || isUndoRow(command))) {
    const touched = yield* groupsAfter({ client, command, read })
    if (O.isNone(touched) || A.contains(touched.value, command.row)) return hold
    const resent = isRow(command)
      ? withCommand(DecideRow.Command.make({ ...command, sawGroup: read.lastGroup }))
      : withCommand(UndoRowStep.Command.make({ ...command, sawGroup: read.lastGroup }))
    return { kind: "send", act: resent }
  }
  if (outcome === "HeldThenSentAgain" && isUndoRow(command)) {
    if (S.is(UndoneSince)(rejection) && !O.contains(R.get(read.undone, command.row), rejection.change)) return hold
    if (S.is(MatchedSince)(rejection) && matchingOf(read) < rejection.matching) return hold
    return { kind: "send", act: redoRowUndo({ command, read }) }
  }
  if (outcome === "HeldThenSentAgain" && isUndoGroup(command) && S.is(ReviewMovedOn)(rejection)) {
    if (read.place.change < rejection.last) return hold
    return { kind: "send", act: withCommand(UndoGroup.Command.make({ ...command, seen: read.place.change })) }
  }
  if (outcome === "StaysUntil" && S.is(GroupedAfter)(rejection)) {
    if (read.place.change < rejection.last || A.some(read.groups, (group) => group.change === rejection.last))
      return hold
    if (isUndoRow(command)) return { kind: "send", act: redoRowUndo({ command, read }) }
    if (isUndoGroup(command)) {
      return { kind: "send", act: withCommand(UndoGroup.Command.make({ ...command, seen: read.place.change })) }
    }
  }
  if (outcome === "SentAgainWithout" && isRow(command) && S.is(MatchedSince)(rejection)) {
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
      stored: skuMoved || A.some(parts, (part) => part.kind === "stored") ? nothingDecided.stored : old.stored,
      place: skuMoved && old.place.kind === "kept" ? nothingDecided.place : old.place
    })
    if (S.toEquivalence(FlagsText)(stripped, nothingDecided)) return drop
    const flags = yield* S.encodeEffect(FlagsText)(stripped)
    return {
      kind: "send",
      act: withCommand(DecideRow.Command.make({ ...command, flags, madeOn: matchingOf(read) }))
    }
  }
  return hold
})
