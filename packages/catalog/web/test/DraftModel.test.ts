/**
 * The two tabs' model client and the delivery order the draft's screen tests can control.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { GroupedAfter } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import { catalogModel } from "@inventory/catalog-web/Catalog"
import { forgetReads } from "@inventory/client/Api"
import { MemberId, OrganizationId, RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { ReviewDecision } from "@inventory/review/ReviewDecision"
import { Act } from "@inventory/review/ReviewTypes"

import { QueuedReviewAct, ReviewActEntry } from "../src/internal/QueuedReviewAct.schema.ts"
import { acknowledgeAct, resumeActs, sendNextAct } from "../src/internal/reviewActQueue.ts"
import {
  ReviewQueueNotKept,
  claimReviewAct,
  restoreReviewQueue,
  reviewQueueKey
} from "../src/internal/reviewActStorage.ts"
import { queueHistoryPress, readReviewHistory } from "../src/internal/reviewHistoryAct.ts"
import { queuePressOnReview } from "../src/internal/reviewPressAct.ts"
import { sendQueuedReviewAct } from "../src/internal/sendQueuedReviewAct.ts"
import { modelWorld } from "./support/modelWorld.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const firstId = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
const organizationId = OrganizationId.make("org_prairie")
const ana = Member.make({
  id: MemberId.make("mem_ana"),
  name: "Ana",
  role: "editor",
  organizationId,
  organizationName: "Prairie"
})
const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana",
  role: "editor",
  organizationId,
  organizationName: "Prairie"
})
const table = StagedTable.make({
  fileName: "items.csv",
  kind: "csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  rows: [{ rowNumber: 2, cells: [StagedCell.make({ text: "HB-8", shown: O.none() })] }],
  notes: []
})
const press = {
  importId,
  row: RowId.make("row-2"),
  step: "leave-row-2-out",
  opening: 0,
  sawGroup: 0,
  covered: false,
  asItReads: false,
  saw: 0,
  sawUndone: 0,
  flags: '{"out":true}',
  madeOn: 0,
  label: "Leave out row 2"
}
const staged = modelWorld({ importId, table, owner: ana, members: [ana, dana] })
const review = catalogModel.queried((client, _get, atLeast) => client.ImportReview({ importId }, { atLeast }), {
  keep: "page",
  reactivityKeys: []
})

it.effect(
  "a command records before its act is delivered, and a second tab can resend its original id",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const one = yield* world.memberAs(ana)
    const two = yield* world.memberAs(ana)
    const act = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab: "tab-1" })
    let kept = O.none<string>()
    const storage = {
      keys: () => O.some([key]),
      read: () => kept,
      write: (_key: string, text: string) => {
        kept = O.some(text)
        return O.some(undefined)
      },
      remove: () => O.some(undefined)
    }
    const queue = [ReviewActEntry.make({ act, state: "waiting" })]
    const claimed = yield* claimReviewAct({ key, storage, queue }).pipe(Effect.orDie)
    const first = yield* Effect.fromOption(claimed).pipe(Effect.orDie)
    const sent = yield* sendQueuedReviewAct({ client: one, act: first.act }).pipe(Effect.orDie)
    const behind = yield* two.ImportActs.list(importId).pipe(Effect.orDie)
    expect(behind.entries).toEqual([])
    const restored = yield* restoreReviewQueue({ key, storage }).pipe(Effect.orDie)
    const saved = yield* Effect.fromOption(restored).pipe(Effect.orDie)
    expect(saved).toEqual(first.queue)
    const replay = yield* pipe(saved, resumeActs, sendNextAct, Effect.fromOption, Effect.orDie)
    const retried = yield* sendQueuedReviewAct({ client: two, act: replay.act }).pipe(Effect.orDie)
    expect(retried).toEqual(sent)
    expect(acknowledgeAct(replay.queue, firstId)).toEqual([])
    yield* world.drain
    const delivered = yield* two.ImportActs.list(importId).pipe(Effect.orDie)
    expect(delivered.entries).toHaveLength(1)
    const read = yield* two.ImportReview({ importId }, { atLeast: sent.commits }).pipe(Effect.orDie)
    expect(read.decisions).toMatchObject([{ row: "row-2", by: ana.id }])
  })
)

it.effect(
  "two members see a real stale-decision rejection, and the winner's act stays in the stream",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const one = yield* world.memberAs(ana)
    const two = yield* world.memberAs(dana)
    yield* one.DecideRow(press, { commandId: firstId }).pipe(Effect.orDie)
    const stale = yield* two
      .DecideRow({ ...press, flags: '{"edits":{"name":"Hex bolt"}}', step: "rename-row-2" })
      .pipe(Effect.result)
    expect(Result.isFailure(stale) && S.is(DecideRow.DecidedSince)(stale.failure)).toBe(true)
    yield* world.drain
    const delivered = yield* two.ImportActs.list(importId).pipe(Effect.orDie)
    expect(delivered.entries).toHaveLength(1)
    const read = yield* two.ImportReview({ importId }).pipe(Effect.orDie)
    expect(read.decisions).toMatchObject([{ row: "row-2", by: ana.id }])
  })
)

it.effect(
  "a tab's catalog atoms read a delivered decision from its own in-process client",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const one = yield* world.memberAs(ana)
    yield* one.DecideRow(press, { commandId: firstId }).pipe(Effect.orDie)
    yield* world.drain
    const registry = yield* world.registryAs(dana)
    const shown = yield* AtomRegistry.getResult(registry, review).pipe(
      Effect.ensuring(Effect.sync(forgetReads)),
      Effect.orDie
    )
    expect(shown.decisions).toMatchObject([{ row: "row-2", by: ana.id }])
  })
)

it.effect(
  "a review press does not reach the model when the browser cannot keep its sending state",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const client = yield* world.memberAs(ana)
    const act = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
    const queue = [ReviewActEntry.make({ act, state: "waiting" })]
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab: "tab-1" })
    const failed = yield* claimReviewAct({ key, queue, storage: { write: O.none, remove: O.none } }).pipe(
      Effect.flatMap((next) =>
        O.match(next, {
          onNone: () => Effect.void,
          onSome: ({ act }) => sendQueuedReviewAct({ client, act }).pipe(Effect.asVoid)
        })
      ),
      Effect.result
    )
    yield* world.drain
    const recorded = yield* client.ImportActs.list(importId).pipe(Effect.orDie)
    expect(failed).toEqual(Result.fail(ReviewQueueNotKept.make({})))
    expect(recorded.entries).toEqual([])
  })
)

it.effect(
  "a fresh review reads the latest undo even when the row has no own decision",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const editor = yield* world.memberAs(ana)
    const reader = yield* world.memberAs(dana)
    yield* editor.DecideRow(press, { commandId: firstId }).pipe(Effect.orDie)
    yield* world.drain
    const before = yield* reader.ImportReview({ importId }).pipe(Effect.orDie)
    expect(before).toMatchObject({ place: { change: 1 }, undone: {}, lastGroup: 0, opening: 0 })
    yield* editor
      .UndoRowStep({
        importId,
        row: press.row,
        step: "undo-row-2",
        undo: 1,
        opening: 0,
        madeOn: 0,
        sawGroup: 0,
        sawUndone: 0,
        covered: false,
        next: noLevel,
        below: ""
      })
      .pipe(Effect.orDie)
    const behind = yield* reader.ImportReview({ importId }).pipe(Effect.orDie)
    expect(behind).toMatchObject({ place: { change: 1 }, undone: {} })
    yield* world.drain
    const read = yield* reader.ImportReview({ importId }).pipe(Effect.orDie)
    expect(read).toMatchObject({ place: { change: 2 }, own: {}, undone: { "row-2": 1 }, lastGroup: 0, opening: 0 })
    const pressAgain = Act.cases.row.make({
      type: "row",
      step: "rename-row-2",
      row: "row-2",
      label: "Rename row 2",
      decision: ReviewDecision.make({ edits: { name: "Hex bolt" } })
    })
    const act = yield* queuePressOnReview({
      importId,
      commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
      read,
      press: pressAgain
    }).pipe(Effect.orDie)
    expect(act.command).toMatchObject({ saw: 0, sawUndone: 1 })
    yield* sendQueuedReviewAct({ client: reader, act }).pipe(Effect.orDie)
    yield* world.drain
    const accepted = yield* reader.ImportReview({ importId }).pipe(Effect.orDie)
    expect(accepted.own).toMatchObject({ "row-2": { change: 3, by: dana.id } })
  })
)

const undoId = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c65")
const redoId = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c66")

it.effect(
  "a new tab undoes and redoes a row from model history, and an invalidated redo leaves the other edit in place",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const firstTab = yield* world.memberAs(ana)
    const other = yield* world.memberAs(dana)
    yield* firstTab.DecideRow(press, { commandId: firstId }).pipe(Effect.orDie)
    yield* world.drain

    const client = yield* world.memberAs(ana)
    const history = yield* readReviewHistory({ client, importId }).pipe(Effect.orDie)
    expect(history).toMatchObject({ undo: [{ step: press.step, kind: "row", rows: [press.row] }], redo: [] })
    const selected = yield* Effect.fromOption(A.head(history.undo)).pipe(Effect.orDie)
    expect(selected).toMatchObject({ step: press.step, change: 1 })
    const read = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    const undo = yield* queueHistoryPress({
      client,
      importId,
      commandId: undoId,
      read,
      selected,
      direction: "undo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    expect(S.is(UndoRowStep.Command)(undo.command)).toBe(true)
    expect(undo.command).toMatchObject({ undo: 1, row: press.row })
    yield* sendQueuedReviewAct({ client, act: undo }).pipe(Effect.orDie)
    yield* world.drain

    const undone = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    expect(undone.own).toEqual({})
    const afterUndo = yield* readReviewHistory({ client, importId }).pipe(Effect.orDie)
    const offered = yield* Effect.fromOption(A.head(afterUndo.redo)).pipe(Effect.orDie)
    expect(offered).toMatchObject({ change: 1, rows: [press.row] })
    const redo = yield* queueHistoryPress({
      client,
      importId,
      commandId: redoId,
      read: undone,
      selected: offered,
      direction: "redo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    expect(S.is(DecideRow.Command)(redo.command)).toBe(true)
    expect(redo.command).toMatchObject({ redoes: 1, flags: press.flags, sawUndone: 1 })
    expect(redo.command).not.toMatchObject({ step: press.step })
    yield* sendQueuedReviewAct({ client, act: redo }).pipe(Effect.orDie)
    yield* world.drain
    const redone = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    expect(redone.own).toMatchObject({ "row-2": { change: 3, by: ana.id } })
    yield* client
      .UndoRowStep({
        importId,
        row: press.row,
        undo: 3,
        step: "undo-redo",
        opening: 0,
        madeOn: 0,
        sawGroup: 0,
        covered: false,
        sawUndone: 1,
        next: noLevel,
        below: ""
      })
      .pipe(Effect.orDie)
    yield* world.drain
    const wait = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    const earlier = yield* Effect.fromOption(A.head(wait.entries)).pipe(Effect.orDie)
    const beforeOther = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    yield* other
      .DecideRow({
        ...press,
        step: "dana-row",
        flags: '{"edits":{"name":"Other edit"}}',
        sawUndone: 3
      })
      .pipe(Effect.orDie)
    yield* world.drain
    const blocked = yield* queueHistoryPress({
      client,
      importId,
      commandId: redoId,
      read: beforeOther,
      selected: earlier,
      direction: "redo"
    }).pipe(Effect.orDie)
    expect(blocked).toEqual(O.none())
    const present = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    expect(present.own).toMatchObject({ "row-2": { change: 5, by: dana.id } })
  })
)

it.effect(
  "a later group leaves the earlier group in history, and group redo repeats the original rows and patch",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const client = yield* world.memberAs(ana)
    const group = {
      importId,
      step: "group-1",
      opening: 0,
      seen: 0,
      madeOn: 0,
      patch: '[{"kind":"leaveOut"}]',
      rows: '[["row-2"]]',
      count: 1,
      label: "Leave out group"
    }
    yield* client.DecideGroup(group).pipe(Effect.orDie)
    yield* world.drain
    const newer = { ...group, step: "group-2", seen: 1, patch: '[{"kind":"putBack"}]' }
    yield* client.DecideGroup(newer).pipe(Effect.orDie)
    yield* world.drain
    const page = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    const olderStep = yield* Effect.fromOption(A.findFirst(page.entries, (step) => step.change === 1)).pipe(
      Effect.orDie
    )
    const top = yield* Effect.fromOption(A.head(page.entries)).pipe(Effect.orDie)
    const read = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    const blocked = yield* queueHistoryPress({
      client,
      importId,
      commandId: firstId,
      read,
      selected: olderStep,
      direction: "undo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    const refusal = yield* Effect.flip(sendQueuedReviewAct({ client, act: blocked })).pipe(Effect.orDie)
    expect(S.is(GroupedAfter)(refusal)).toBe(true)
    const stillPresent = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    expect(stillPresent.entries).toContainEqual(olderStep)
    const undo = yield* queueHistoryPress({
      client,
      importId,
      commandId: undoId,
      read,
      selected: top,
      direction: "undo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    yield* sendQueuedReviewAct({ client, act: undo }).pipe(Effect.orDie)
    yield* world.drain
    const history = yield* readReviewHistory({ client, importId }).pipe(Effect.orDie)
    const offered = yield* Effect.fromOption(A.head(history.redo)).pipe(Effect.orDie)
    expect(history.redo).toMatchObject([{ step: newer.step, change: 2, kind: "group", rows: ["row-2"] }])
    const undone = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    const redo = yield* queueHistoryPress({
      client,
      importId,
      commandId: redoId,
      read: undone,
      selected: offered,
      direction: "redo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    expect(S.is(DecideGroup.Command)(redo.command)).toBe(true)
    expect(redo.command).toMatchObject({
      redoes: 2,
      patch: newer.patch,
      rows: newer.rows,
      count: newer.count
    })
    expect(redo.command).not.toMatchObject({ step: newer.step })
    yield* sendQueuedReviewAct({ client, act: redo }).pipe(Effect.orDie)
    yield* world.drain
    const redone = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    expect(redone.entries).toContainEqual(expect.objectContaining({ step: redoId, change: 4, inForce: true }))
  })
)
