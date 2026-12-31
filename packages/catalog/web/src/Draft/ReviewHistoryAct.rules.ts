/**
 * Translate a Review history press to a command using the model's recorded step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { coveredAfter, matchingOf, undoneAt } from "@inventory/catalog-domain/Delivery/ReviewBasis.rules"
import { DecisionStep, latestChange } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { ActionNoticeText } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import type { RequestId } from "@inventory/kernel/Ids"
import { HistoryStep, decodeActionNotice } from "@inventory/review/Draft/values/HistoryStep.value"
import { ReviewHistory } from "@inventory/review/Draft/values/ReviewHistory.value"

import type { ReviewRead } from "./ReviewPressAct.rules.ts"
import { QueuedReviewAct } from "./values/QueuedReviewAct.value.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>

type Input = {
  readonly client: Client
  readonly importId: ImportId
  readonly commandId: RequestId
  readonly read: ReviewRead
  readonly selected: Pick<DecisionStep, "step" | "change">
  readonly direction: "Undo" | "Redo"
}

/** What the server committed for an act, as its receipt names it. */
type Commits = Effect.Success<ReturnType<Client["DecideRow"]>>["commits"]

type ActsOptions = NonNullable<Parameters<Client["ImportActs"]["list"]>[1]>

/**
 * Read the action case carried by a Catalog history step, if one was recorded.
 *
 * @category converting
 */
export const reviewNoticeFromText = (text: string) => O.flatMap(ActionNoticeText.encodeOption(text), decodeActionNotice)

/**
 * The rows a recorded group decision covers, read from the text it was stored as.
 *
 * @category converting
 */
export const decodeGroupRows = (rows: GroupRows.Encoded): Effect.Effect<GroupRows, S.SchemaError> =>
  GroupRows.decodeEffect(rows)

/**
 * An import's recorded acts that match `where`, read page by page as the model pages them.
 *
 * @category programs
 */
export const importActs = ({
  client,
  importId,
  where
}: {
  readonly client: Client
  readonly importId: Parameters<Client["ImportActs"]["list"]>[0]
  readonly where: NonNullable<ActsOptions["where"]>
}): Stream.Stream<ActEvent, Effect.Error<ReturnType<Client["ImportActs"]["list"]>>> =>
  Stream.paginate(O.none<number>(), (after) =>
    Effect.map(
      client.ImportActs.list(importId, { where, ...R.getSomes({ after }) }),
      (page) => [A.map(page.entries, ({ event }) => event), O.map(O.fromNullOr(page.cursor), O.some)] as const
    )
  )

type ActEvent = Effect.Success<ReturnType<Client["ImportActs"]["list"]>>["entries"][number]["event"]

type StepsError = Effect.Error<ReturnType<Client["MySteps"]>>
type RowUnderError = Effect.Error<ReturnType<Client["MyStepUnder"]>>
type GroupReadError = Effect.Error<ReturnType<Client["ImportActs"]["list"]>>

/** The member's recorded steps on the import, one page of them at a time, as the model pages them. */
const myStepPages = ({
  client,
  importId,
  atLeast
}: Pick<Input, "client" | "importId"> & {
  readonly atLeast: Commits
}): Stream.Stream<ReadonlyArray<DecisionStep>, StepsError> =>
  Stream.paginate(O.none<string>(), (after) =>
    Effect.map(
      client.MySteps({ importId }, { atLeast, ...R.getSomes({ after }) }),
      (page) => [[page.entries], O.map(O.fromNullOr(page.cursor), O.some)] as const
    )
  )

const findStep = (input: Input): Effect.Effect<O.Option<DecisionStep>, StepsError> =>
  myStepPages({ ...input, atLeast: [] }).pipe(
    Stream.flattenIterable,
    Stream.filter((entry) => entry.step === input.selected.step && entry.change === input.selected.change),
    Stream.runHead
  )

const groupActs = ({
  client,
  importId,
  changes
}: Pick<Input, "client" | "importId"> & { readonly changes: ReadonlyArray<number> }): Effect.Effect<
  ReadonlyArray<GroupDecided.Event>,
  GroupReadError
> =>
  A.isReadonlyArrayNonEmpty(changes)
    ? importActs({ client, importId, where: { change: { in: changes } } }).pipe(
        Stream.filter(GroupDecided.Event.is),
        Stream.runCollect
      )
    : Effect.succeed([])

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
    madeOn: matchingOf(read),
    sawGroup: read.lastGroup,
    sawUndone: undoneAt(read, row),
    covered: coveredAfter(read, row, selected.change)
  })
  return O.some(QueuedReviewAct.make({ commandId, command }))
})

/**
 * Build a history command with the place the user saw at the press.
 *
 * @category programs
 */
export const queueHistoryPress = Effect.fnUntraced(function* (
  input: Input
): Effect.fn.Return<O.Option<QueuedReviewAct>, StepsError | RowUnderError | GroupReadError | S.SchemaError> {
  const offered = yield* findStep(input)
  if (O.isNone(offered)) return O.none()
  const selected = offered.value
  if (input.direction === "Undo") return yield* undo({ ...input, selected })
  if (!selected.redo) return O.none()
  const { importId, commandId, read } = input
  const notice = yield* selected.notice.pipe(O.map(ActionNoticeText.decodeEffect), Effect.transposeOption)
  // Keep the place that backed the press. A decision received after the press must still be able to refuse it.
  const life = {
    importId,
    opening: read.opening,
    madeOn: matchingOf(read),
    redoes: O.some(selected.change),
    step: commandId,
    label: selected.label,
    ...R.getSomes({ notice })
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
  const change = O.match(R.get(read.own, row), { onNone: () => 0, onSome: ({ change }) => change })
  const command = DecideRow.Command.make({
    ...life,
    row,
    flags,
    covered: coveredAfter(read, row, change),
    asItReads: false,
    saw: change,
    sawGroup: read.lastGroup,
    sawUndone: undoneAt(read, row)
  })
  return O.some(QueuedReviewAct.make({ commandId, command }))
})

/**
 * The member's Undo and Redo offers, and how far the answer they came in reaches.
 *
 * @category models
 */
export interface ReviewHistoryRead {
  readonly stacks: ReviewHistory
  /** The change of the member's newest act the answer holds, offered or not: 0 for none. */
  readonly reaches: number
}

/**
 * Read the member's recorded Undo and Redo offers in display order, once the model has the writes of `atLeast`.
 *
 * **Gotchas**
 *
 * An answer can lack a write of `atLeast`. The model's history stops before a group act whose rows have not arrived,
 * and those come on the group's own stream, which the receipt of a later act does not name. `reaches` says whether the
 * act is in.
 *
 * @category programs
 */
export const readReviewHistory = (
  input: Pick<Input, "client" | "importId"> & { readonly atLeast: Commits }
): Effect.Effect<ReviewHistoryRead, StepsError | GroupReadError | S.SchemaError> =>
  myStepPages(input).pipe(
    Stream.runFoldEffect(
      (): ReviewHistoryRead => ({ stacks: ReviewHistory.make({ undo: [], redo: [] }), reaches: 0 }),
      Effect.fnUntraced(function* (
        { stacks, reaches },
        entries
      ): Effect.fn.Return<ReviewHistoryRead, GroupReadError | S.SchemaError> {
        const offered = A.filter(entries, (step) => step.inForce || step.redo)
        const groups = yield* groupActs({
          ...input,
          changes: A.map(A.filter(offered, DecisionStep.guards.Group), (step) => step.change)
        })
        const groupsByChange = MutableHashMap.fromIterable(A.map(groups, (group) => [group.change, group] as const))
        const shown = yield* Effect.forEach(
          offered,
          Effect.fnUntraced(function* (entry): Effect.fn.Return<O.Option<HistoryStep>, S.SchemaError> {
            const { step, change, label } = entry
            const notice = O.flatMap(entry.notice, decodeActionNotice)
            if (DecisionStep.guards.Row(entry)) {
              return O.some(HistoryStep.make({ step, change, label, notice, kind: "Row", rows: [entry.row] }))
            }
            const group = MutableHashMap.get(groupsByChange, change)
            if (O.isNone(group) || group.value.step !== step) return O.none()
            const rows = yield* decodeGroupRows(group.value.rows)
            return O.some(
              HistoryStep.make({ step, change, label, notice, kind: "Group", rows: A.dedupe(A.flatten(rows)) })
            )
          }),
          { concurrency: 1 }
        )
        const kept = A.getSomes(
          A.zipWith(offered, shown, (entry, step) => O.map(step, (step) => ({ inForce: entry.inForce, step })))
        )
        const stackOf = (inForce: boolean) =>
          A.map(
            A.filter(kept, (shown) => shown.inForce === inForce),
            ({ step }) => step
          )
        return {
          stacks: ReviewHistory.make({
            undo: A.appendAll(stacks.undo, stackOf(true)),
            redo: A.appendAll(stacks.redo, stackOf(false))
          }),
          reaches: A.reduce(entries, reaches, (newest, step) => Num.max(newest, latestChange(step)))
        }
      })
    )
  )
