/**
 * Translate a Review history press to a command using the model's recorded step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { DecisionStep } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import type { RequestId } from "@inventory/kernel/Ids"

import { QueuedReviewAct } from "./QueuedReviewAct.schema.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>

type Input = {
  readonly client: Client
  readonly importId: ImportId
  readonly commandId: RequestId
  readonly read: Effect.Success<ReturnType<Client["ImportReview"]>>
  readonly selected: DecisionStep
  readonly direction: "undo" | "redo"
}

type StepsError = Effect.Error<ReturnType<Client["MySteps"]>>
type RowUnderError = Effect.Error<ReturnType<Client["MyStepUnder"]>>
type GroupReadError = Effect.Error<ReturnType<Client["ImportActs"]["list"]>>

const findRedo = Effect.fnUntraced(function* ({
  client,
  importId,
  selected
}: Input): Effect.fn.Return<O.Option<DecisionStep>, StepsError> {
  let after = O.none<string>()
  do {
    const page: Effect.Success<ReturnType<Client["MySteps"]>> = yield* client.MySteps(
      { importId },
      O.match(after, { onNone: () => ({}), onSome: (after) => ({ after }) })
    )
    const found = A.findFirst(page.entries, (entry) => entry.step === selected.step && entry.change === selected.change)
    if (O.isSome(found)) return O.filter(found, (entry) => entry.redo)
    after = O.fromNullOr(page.cursor)
  } while (O.isSome(after))
  return O.none()
})

const isGroupAct = S.is(GroupDecided.Event)

const readOriginalGroup = Effect.fnUntraced(function* ({
  client,
  importId,
  selected
}: Input): Effect.fn.Return<O.Option<GroupDecided.Event>, GroupReadError> {
  let after = O.none<number>()
  do {
    const page: Effect.Success<ReturnType<Client["ImportActs"]["list"]>> = yield* client.ImportActs.list(
      importId,
      O.match(after, { onNone: () => ({}), onSome: (after) => ({ after }) })
    )
    for (const { event } of page.entries) {
      if (isGroupAct(event) && event.change === selected.change && event.step === selected.step) return O.some(event)
    }
    after = O.fromNullOr(page.cursor)
  } while (O.isSome(after))
  return O.none()
})

const undo = Effect.fnUntraced(function* ({
  client,
  importId,
  commandId,
  read,
  selected
}: Input): Effect.fn.Return<O.Option<QueuedReviewAct>, RowUnderError> {
  if (!selected.inForce) return O.none()
  const life = { importId, undo: selected.change, opening: read.opening }
  if (DecisionStep.guards.Group(selected)) {
    const command = UndoGroup.Command.make({ ...life, seen: read.place.change, step: selected.step })
    return O.some(QueuedReviewAct.make({ commandId, command }))
  }
  const under = yield* client.MyStepUnder({ importId, change: selected.change })
  if (O.isNone(under) || under.value.row !== selected.row) return O.none()
  const { row, next, below } = under.value
  const command = UndoRowStep.Command.make({
    ...life,
    row,
    next,
    below,
    step: commandId,
    madeOn: O.match(A.last(read.columnsAt), { onNone: () => 0, onSome: ({ matching }) => matching }),
    sawGroup: read.lastGroup,
    sawUndone: O.match(R.get(read.undone, row), { onNone: () => 0, onSome: (change) => change }),
    covered: A.some(
      read.groups,
      ({ change, parts }) => change > selected.change && A.some(parts, ({ rows }) => A.contains(rows, row))
    )
  })
  return O.some(QueuedReviewAct.make({ commandId, command }))
})

/** Build a history command with the place the user saw at the press. */
export const queueHistoryPress = Effect.fnUntraced(function* (
  input: Input
): Effect.fn.Return<O.Option<QueuedReviewAct>, StepsError | RowUnderError | GroupReadError> {
  if (input.direction === "undo") return yield* undo(input)
  const { importId, commandId, read } = input
  const offered = yield* findRedo(input)
  if (O.isNone(offered)) return O.none()
  const selected = offered.value
  // Keep the place that backed the press. A decision received after the press must still be able to refuse it.
  const life = {
    importId,
    opening: read.opening,
    madeOn: O.match(A.last(read.columnsAt), { onNone: () => 0, onSome: ({ matching }) => matching }),
    redoes: selected.change,
    step: commandId,
    label: selected.label
  }
  if (DecisionStep.guards.Group(selected)) {
    const original = yield* readOriginalGroup(input)
    return O.map(original, ({ patch, rows, count }) =>
      QueuedReviewAct.make({
        commandId,
        command: DecideGroup.Command.make({ ...life, patch, rows, count, seen: read.place.change })
      })
    )
  }
  const { row, flags } = selected
  const own = R.get(read.own, row)
  const change = O.match(own, { onNone: () => 0, onSome: ({ change }) => change })
  const covered = A.some(
    read.groups,
    ({ change: group, parts }) => group > change && A.some(parts, ({ rows }) => A.contains(rows, row))
  )
  const command = DecideRow.Command.make({
    ...life,
    row,
    flags,
    covered,
    asItReads: false,
    saw: change,
    sawGroup: read.lastGroup,
    sawUndone: O.match(R.get(read.undone, row), { onNone: () => 0, onSome: (change) => change })
  })
  return O.some(QueuedReviewAct.make({ commandId, command }))
})
