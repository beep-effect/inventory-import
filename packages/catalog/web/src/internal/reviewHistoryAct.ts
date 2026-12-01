/**
 * Translate a Review history press to a command using the model's recorded step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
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
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import type { RequestId } from "@inventory/kernel/Ids"
import { HistoryStep, ReviewHistory } from "@inventory/review/ReviewTypes"

import { QueuedReviewAct } from "./QueuedReviewAct.schema.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>

type Input = {
  readonly client: Client
  readonly importId: ImportId
  readonly commandId: RequestId
  readonly read: Effect.Success<ReturnType<Client["ImportReview"]>>
  readonly selected: Pick<DecisionStep, "step" | "change">
  readonly direction: "undo" | "redo"
}

type StepsError = Effect.Error<ReturnType<Client["MySteps"]>>
type RowUnderError = Effect.Error<ReturnType<Client["MyStepUnder"]>>
type GroupReadError = Effect.Error<ReturnType<Client["ImportActs"]["list"]>>

const findStep = Effect.fnUntraced(function* ({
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
    if (O.isSome(found)) return found
    after = O.fromNullOr(page.cursor)
  } while (O.isSome(after))
  return O.none()
})

const isGroupAct = S.is(GroupDecided.Event)

const groupActs = Effect.fnUntraced(function* ({
  client,
  importId,
  changes
}: Pick<Input, "client" | "importId"> & { readonly changes: ReadonlyArray<number> }): Effect.fn.Return<
  ReadonlyArray<GroupDecided.Event>,
  GroupReadError
> {
  if (!A.isReadonlyArrayNonEmpty(changes)) return []
  const acts: Array<GroupDecided.Event> = []
  let after = O.none<number>()
  do {
    const page: Effect.Success<ReturnType<Client["ImportActs"]["list"]>> = yield* client.ImportActs.list(importId, {
      where: { change: { in: changes } },
      ...O.match(after, { onNone: () => ({}), onSome: (after) => ({ after }) })
    })
    for (const { event } of page.entries) {
      if (isGroupAct(event)) acts.push(event)
    }
    after = O.fromNullOr(page.cursor)
  } while (O.isSome(after))
  return acts
})

const undo = Effect.fnUntraced(function* ({
  client,
  importId,
  commandId,
  read,
  selected
}: Omit<Input, "selected"> & { readonly selected: DecisionStep }): Effect.fn.Return<
  O.Option<QueuedReviewAct>,
  RowUnderError
> {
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
  const offered = yield* findStep(input)
  if (O.isNone(offered)) return O.none()
  const selected = offered.value
  if (input.direction === "undo") return yield* undo({ ...input, selected })
  if (!selected.redo) return O.none()
  const { importId, commandId, read } = input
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
    const groups = yield* groupActs({ ...input, changes: [selected.change] })
    const original = A.findFirst(groups, (group) => group.step === selected.step)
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

/** Read the member's recorded Undo and Redo offers in display order. */
export const readReviewHistory = Effect.fnUntraced(function* (
  input: Pick<Input, "client" | "importId">
): Effect.fn.Return<ReviewHistory, StepsError | GroupReadError | S.SchemaError> {
  const { client, importId } = input
  const undo: Array<HistoryStep> = []
  const redo: Array<HistoryStep> = []
  let after = O.none<string>()
  do {
    const page: Effect.Success<ReturnType<Client["MySteps"]>> = yield* client.MySteps(
      { importId },
      O.match(after, { onNone: () => ({}), onSome: (after) => ({ after }) })
    )
    const offered = A.filter(page.entries, (step) => step.inForce || step.redo)
    const groups = yield* groupActs({
      ...input,
      changes: A.map(A.filter(offered, DecisionStep.guards.Group), (step) => step.change)
    })
    const groupsByChange = MutableHashMap.fromIterable(A.map(groups, (group) => [group.change, group] as const))
    for (const entry of offered) {
      const { step, change, label } = entry
      const stack = entry.inForce ? undo : redo
      if (DecisionStep.guards.Row(entry)) {
        stack.push(HistoryStep.make({ step, change, label, kind: "row", rows: [entry.row] }))
      } else {
        const group = MutableHashMap.get(groupsByChange, change)
        if (O.isNone(group) || group.value.step !== step) continue
        const rows = yield* S.decodeEffect(GroupRows)(group.value.rows)
        stack.push(HistoryStep.make({ step, change, label, kind: "group", rows: A.dedupe(A.flatten(rows)) }))
      }
    }
    after = O.fromNullOr(page.cursor)
  } while (O.isSome(after))
  return ReviewHistory.make({ undo, redo })
})
