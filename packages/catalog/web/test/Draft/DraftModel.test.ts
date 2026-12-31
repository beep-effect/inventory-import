/**
 * The two tabs' model client and the delivery order the draft's screen tests can control.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { sharedStorage } from "@beep/browser/Storage"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { wholeReview } from "@inventory/catalog-domain/Draft/WholeReview.rules"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { GroupedAfter } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { ActionNotice, ActionNoticeText } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import { catalogModel } from "@inventory/catalog-web/Catalog.runtime"
import { lineGroups } from "@inventory/catalog-web/Draft/LeftOver.rules"
import { retryQueuedReviewAct } from "@inventory/catalog-web/Draft/RetryQueuedReviewAct.rules"
import {
  acknowledgeAct,
  applyReviewReceipt,
  isReadBack,
  resumeActs,
  sendNextAct,
  waitingReviewPress
} from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
import {
  ReviewQueueNotKept,
  claimReviewAct,
  restoreReviewQueue,
  reviewQueueKey,
  saveReviewQueue
} from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
import { queueHistoryPress, readReviewHistory } from "@inventory/catalog-web/Draft/ReviewHistoryAct.rules"
import { queuePressOnReview } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
import {
  QueuedActRefused,
  attemptQueuedReviewAct,
  sendQueuedReviewAct
} from "@inventory/catalog-web/Draft/SendQueuedReviewAct.rules"
import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import {
  ActHeld,
  ActNotSaved,
  ActSent,
  ActWaiting,
  ReviewActEntry
} from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import {
  followLiveReviewOf,
  liveReviewHistoryOf,
  liveReviewLinesOf,
  liveReviewNotSavedOf,
  liveReviewPressOf,
  liveReviewReadyOf,
  liveReviewWaitingOf,
  retryLiveReviewOf,
  settleLiveReviewOf
} from "@inventory/catalog-web/Review/LiveReview.atoms"
import { modelMatchNoticesOf } from "@inventory/catalog-web/Review/MatchNotices.atoms"
import { modelLookingOnlyOf } from "@inventory/catalog-web/Review/ReviewStep.atoms"
import { forgetReads } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import { thisTab } from "@inventory/client/Tab.atoms"
import { MemberId, OrganizationId, RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import type { ReviewHistory } from "@inventory/review/Draft/values/ReviewHistory.value"
import { progressStorage } from "@inventory/review/SavedProgress/ProgressWrites.browser"

import { textFile } from "../support/files.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { stage } from "../support/stage.ts"
import { installTabStorage } from "../support/tabStorage.ts"
import { makeWebLocks } from "../support/webLocks.adapter.ts"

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
  kind: "Csv",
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
  label: "Leave out row 2",
  redoes: O.none(),
  notice: ""
}
const staged = modelWorld({ importId, table, owner: ana, members: [ana, dana] })
const review = catalogModel.queried((client, _get, atLeast) => client.ImportReview({ importId }, { atLeast }), {
  keep: "Page",
  reactivityKeys: []
})

const tabStorage = (key: string) => {
  let kept = O.none<string>()
  return {
    keys: () => O.some([key]),
    read: () => kept,
    write: dual(2, (_key: string, text: string): O.Option<void> => {
      kept = O.some(text)
      return O.some(undefined)
    }),
    remove: () => O.some(undefined)
  }
}

it.effect(
  "a command records before its act is delivered, and a second tab can resend its original id",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const one = yield* world.memberAs(ana)
    const two = yield* world.memberAs(ana)
    const act = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab: "tab-1" })
    const storage = tabStorage(key)
    const queue = [ActWaiting.make({ act })]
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
  "restoring a send with a lost acknowledgement keeps the colleague's newer decision on the row",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const firstTab = yield* world.memberAs(ana)
    const colleague = yield* world.memberAs(dana)
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab: "tab-1" })
    const storage = tabStorage(key)
    const original = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
    const sending = yield* claimReviewAct({ key, storage, queue: [ActWaiting.make({ act: original })] }).pipe(
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )
    // The host records the command, but the tab never clears its saved send.
    const receipt = yield* sendQueuedReviewAct({ client: firstTab, act: sending.act }).pipe(Effect.orDie)
    yield* world.drain

    const read = yield* colleague.ImportReview({ importId }).pipe(Effect.orDie)
    const edits = { name: "Hex bolt" }
    const next = yield* queuePressOnReview({
      importId,
      commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
      read,
      press: Act.cases.Row.make({
        type: "Row",
        step: "rename-row-2",
        row: press.row,
        label: "Rename row 2",
        decision: ReviewDecision.make({ edits })
      })
    }).pipe(Effect.orDie)
    yield* sendQueuedReviewAct({ client: colleague, act: next }).pipe(Effect.orDie)
    yield* world.drain

    const reopened = yield* world.memberAs(ana)
    const saved = yield* restoreReviewQueue({ key, storage }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    const replay = yield* pipe(saved, resumeActs, sendNextAct, Effect.fromOption, Effect.orDie)
    expect(replay.act.commandId).toBe(firstId)
    const replayReceipt = yield* sendQueuedReviewAct({ client: reopened, act: replay.act }).pipe(Effect.orDie)
    expect(replayReceipt).toEqual(receipt)
    yield* world.drain
    const stream = yield* reopened.ImportActs.list(importId).pipe(Effect.orDie)
    expect(stream.entries).toHaveLength(2)
    const after = yield* reopened.ImportReview({ importId }).pipe(Effect.orDie)
    expect(after.decisions).toMatchObject([{ row: press.row, by: dana.id, decision: RowDecision.fromFlags({ edits }) }])
  })
)

it.effect(
  "a save first delivered after a reload is held when the new page already changed the same row",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const oldPage = yield* world.memberAs(ana)
    const original = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab: "tab-1" })
    const inFlight = yield* claimReviewAct({
      key,
      storage: tabStorage(key),
      queue: [ActWaiting.make({ act: original })]
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)

    // Deliver the new page's request before the one already sent by the old page.
    const newPage = yield* world.memberAs(ana)
    const edits = { name: "New page edit" }
    yield* newPage
      .DecideRow({
        ...press,
        step: "rename-after-reload",
        label: "Rename row 2",
        flags: '{"edits":{"name":"New page edit"}}'
      })
      .pipe(Effect.orDie)
    const late = yield* Effect.flip(attemptQueuedReviewAct({ client: oldPage, act: inFlight.act })).pipe(Effect.orDie)
    assertTrue(QueuedActRefused.is(late))
    expect(late.outcome).toBe("Held")
    assertTrue(DecideRow.DecidedSince.is(late.rejection))
    yield* world.drain
    const stream = yield* newPage.ImportActs.list(importId).pipe(Effect.orDie)
    expect(stream.entries).toHaveLength(1)
    const after = yield* newPage.ImportReview({ importId }).pipe(Effect.orDie)
    expect(after.decisions).toMatchObject([{ row: press.row, by: ana.id, decision: RowDecision.fromFlags({ edits }) }])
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
    assertTrue(Result.isFailure(stale))
    assertTrue(DecideRow.DecidedSince.is(stale.failure))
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
    const queue = [ActWaiting.make({ act })]
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab: "tab-1" })
    const failed = yield* claimReviewAct({
      key,
      queue,
      storage: { write: dual(2, (_key: string, _text: string): O.Option<void> => O.none()), remove: O.none }
    }).pipe(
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
    const pressAgain = Act.cases.Row.make({
      type: "Row",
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

it.effect(
  "a queued row command reports a declared conflict as held and leaves the accepted row intact",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* staged
    const first = yield* world.memberAs(ana)
    const behind = yield* world.memberAs(dana)
    yield* first.DecideRow(press, { commandId: firstId }).pipe(Effect.orDie)
    yield* world.drain
    const act = QueuedReviewAct.make({
      commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c68"),
      command: DecideRow.Command.make({ ...press, step: "stale-row", flags: '{"edits":{"name":"Stale"}}' })
    })
    const refusal = yield* Effect.flip(attemptQueuedReviewAct({ client: behind, act })).pipe(Effect.orDie)
    assertTrue(QueuedActRefused.is(refusal))
    expect(refusal).toMatchObject({ outcome: "Held" })
    const picture = yield* behind.ImportReview({ importId }).pipe(Effect.orDie)
    expect(picture.own).toMatchObject({ "row-2": { change: 1, by: ana.id } })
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
    const notice = ActionNotice.cases.ActionChanged.make({})
    const noticeText = yield* ActionNoticeText.decodeEffect(notice).pipe(Effect.orDie)
    yield* firstTab.DecideRow({ ...press, notice: noticeText }, { commandId: firstId }).pipe(Effect.orDie)
    yield* world.drain

    const client = yield* world.memberAs(ana)
    const { stacks: history } = yield* readReviewHistory({ client, importId, atLeast: [] }).pipe(Effect.orDie)
    expect(history).toMatchObject({ undo: [{ step: press.step, kind: "Row", rows: [press.row] }], redo: [] })
    const selected = yield* Effect.fromOption(A.head(history.undo)).pipe(Effect.orDie)
    expect(selected).toMatchObject({ step: press.step, change: 1, notice: O.some(notice) })
    const read = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    const undo = yield* queueHistoryPress({
      client,
      importId,
      commandId: undoId,
      read,
      selected,
      direction: "Undo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    assertTrue(UndoRowStep.Command.is(undo.command))
    expect(undo.command).toMatchObject({ undo: 1, row: press.row })
    yield* sendQueuedReviewAct({ client, act: undo }).pipe(Effect.orDie)
    yield* world.drain

    const undone = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    expect(undone.own).toEqual({})
    const { stacks: afterUndo, reaches } = yield* readReviewHistory({ client, importId, atLeast: [] }).pipe(
      Effect.orDie
    )
    // The undo is the member's newest act, though the step it took back is offered under its own change.
    expect(reaches).toBe(2)
    const offered = yield* Effect.fromOption(A.head(afterUndo.redo)).pipe(Effect.orDie)
    expect(offered).toMatchObject({ change: 1, rows: [press.row], notice: O.some(notice) })
    const redo = yield* queueHistoryPress({
      client,
      importId,
      commandId: redoId,
      read: undone,
      selected: offered,
      direction: "Redo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    assertTrue(DecideRow.Command.is(redo.command))
    expect(redo.command).toMatchObject({ redoes: O.some(1), flags: press.flags, sawUndone: 1, notice: noticeText })
    expect(redo.command).not.toMatchObject({ step: press.step })
    yield* sendQueuedReviewAct({ client, act: redo }).pipe(Effect.orDie)
    yield* world.drain
    const redone = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    expect(redone.own).toMatchObject({ "row-2": { change: 3, by: ana.id } })
    const { stacks: reloaded } = yield* readReviewHistory({ client, importId, atLeast: [] }).pipe(Effect.orDie)
    expect(reloaded.undo).toMatchObject([{ step: redoId, change: 3, notice: O.some(notice) }])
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
      direction: "Redo"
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
      patch: '[{"kind":"LeaveOut"}]',
      rows: '[["row-2"]]',
      count: 1,
      label: "Historical group text",
      redoes: O.none(),
      notice: ""
    }
    yield* client.DecideGroup(group).pipe(Effect.orDie)
    yield* world.drain
    const notice = ActionNotice.cases.ActionPutBack.make({})
    const noticeText = yield* ActionNoticeText.decodeEffect(notice).pipe(Effect.orDie)
    const newer = { ...group, step: "group-2", seen: 1, patch: '[{"kind":"PutBack"}]', notice: noticeText }
    yield* client.DecideGroup(newer).pipe(Effect.orDie)
    yield* world.drain
    const page = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    const olderStep = yield* Effect.fromOption(A.findFirst(page.entries, (step) => step.change === 1)).pipe(
      Effect.orDie
    )
    expect(olderStep).toMatchObject({ label: "Historical group text", notice: O.none() })
    const top = yield* Effect.fromOption(A.head(page.entries)).pipe(Effect.orDie)
    const read = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    const blocked = yield* queueHistoryPress({
      client,
      importId,
      commandId: firstId,
      read,
      selected: olderStep,
      direction: "Undo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    const refusal = yield* Effect.flip(sendQueuedReviewAct({ client, act: blocked })).pipe(Effect.orDie)
    assertTrue(GroupedAfter.is(refusal))
    const stillPresent = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    expect(stillPresent.entries).toContainEqual(olderStep)
    const undo = yield* queueHistoryPress({
      client,
      importId,
      commandId: undoId,
      read,
      selected: top,
      direction: "Undo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    yield* sendQueuedReviewAct({ client, act: undo }).pipe(Effect.orDie)
    yield* world.drain
    const { stacks: history } = yield* readReviewHistory({ client, importId, atLeast: [] }).pipe(Effect.orDie)
    const offered = yield* Effect.fromOption(A.head(history.redo)).pipe(Effect.orDie)
    expect(history.redo).toMatchObject([
      { step: newer.step, change: 2, kind: "Group", rows: ["row-2"], notice: O.some(notice) }
    ])
    const undone = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    const redo = yield* queueHistoryPress({
      client,
      importId,
      commandId: redoId,
      read: undone,
      selected: offered,
      direction: "Redo"
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    assertTrue(DecideGroup.Command.is(redo.command))
    expect(redo.command).toMatchObject({
      redoes: O.some(2),
      patch: newer.patch,
      rows: newer.rows,
      count: newer.count,
      notice: noticeText
    })
    expect(redo.command).not.toMatchObject({ step: newer.step })
    yield* sendQueuedReviewAct({ client, act: redo }).pipe(Effect.orDie)
    yield* world.drain
    const redone = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    expect(redone.entries).toContainEqual(
      expect.objectContaining({ step: redoId, change: 4, inForce: true, notice: O.some(notice) })
    )
  })
)

it.effect(
  "a row from a stale review is retried only if the group's recorded rows leave it untouched",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const twoRows = StagedTable.make(
      Struct.assign(table, {
        rows: [...table.rows, { rowNumber: 3, cells: [StagedCell.make({ text: "HB-9", shown: O.none() })] }]
      })
    )
    const world = yield* modelWorld({ importId, table: twoRows, owner: ana, members: [ana, dana] })
    const client = yield* world.memberAs(ana)
    const other = yield* world.memberAs(dana)
    const before = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    yield* other
      .DecideGroup({
        importId,
        step: "other-group",
        opening: 0,
        seen: 0,
        madeOn: 0,
        patch: '[{"kind":"LeaveOut"}]',
        rows: '[["row-2"]]',
        count: 1,
        label: "Leave out group",
        redoes: O.none(),
        notice: ""
      })
      .pipe(Effect.orDie)
    yield* world.drain
    const read = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    expect(read.lastGroup).toBe(1)
    const untouched = QueuedReviewAct.make({
      commandId: firstId,
      command: DecideRow.Command.make({ ...press, row: RowId.make("row-3"), step: "leave-out-3" })
    })
    const touched = QueuedReviewAct.make({ commandId: undoId, command: DecideRow.Command.make(press) })
    for (const act of [untouched, touched]) {
      const error = yield* Effect.flip(attemptQueuedReviewAct({ client, act })).pipe(Effect.orDie)
      const refusal = yield* QueuedActRefused.decodeUnknownEffect(error).pipe(Effect.orDie)
      expect(refusal.outcome).toBe("ByTheGroupsRows")
      const early = yield* retryQueuedReviewAct({ client, act, refusal, read: before }).pipe(Effect.orDie)
      expect(early.kind).toBe("Hold")
      const now = yield* retryQueuedReviewAct({ client, act, refusal, read }).pipe(Effect.orDie)
      expect(now.kind).toBe(act === touched ? "Hold" : "Send")
      if (now.kind === "Send") {
        expect(now.act.commandId).not.toBe(act.commandId)
        yield* sendQueuedReviewAct({ client, act: now.act }).pipe(Effect.orDie)
      }
    }
    yield* world.drain
    const seen = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    expect(seen.own).toMatchObject({ "row-3": { change: 2, by: ana.id } })
  })
)

it.effect(
  "the live press atom saves a command before recording it and clears the queue after the model read includes it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { writes } = yield* installTabStorage()
    const world = yield* staged
    const client = yield* world.memberAs(ana)
    const registry = yield* world.registryAs(ana)
    const read = importReviewOf(importId)
    yield* Effect.acquireRelease(
      Effect.sync(() => registry.mount(read)),
      (release) => Effect.sync(release)
    )
    yield* AtomRegistry.getResult(registry, read, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const warnings: Array<number> = []
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        registry.subscribe(liveReviewNotSavedOf(importId), (count) => warnings.push(count), { immediate: true })
      ),
      (release) => Effect.sync(release)
    )
    registry.set(
      liveReviewPressOf(importId),
      Act.cases.Row.make({
        type: "Row",
        step: "live-edit",
        row: "row-2",
        label: "Leave out row 2",
        decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
      })
    )
    yield* world.drain
    const offered = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    expect(offered.entries).toContainEqual(expect.objectContaining({ step: "live-edit", inForce: true }))
    yield* AtomRegistry.toStream(registry, liveReviewWaitingOf(importId)).pipe(
      Stream.filter((waiting) => waiting === 0),
      Stream.take(1),
      Stream.runDrain
    )
    expect(A.some(writes, (saved) => Str.includes('"state":"Waiting"')(saved))).toBe(true)
    expect(A.some(writes, (saved) => Str.includes('"state":"Sent"')(saved))).toBe(true)
    expect(warnings).toEqual([0])
  })
)

it.effect(
  "a review whose live reads never open is still edited",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    yield* installTabStorage()
    const world = yield* staged
    const client = yield* world.memberAs(ana)
    const unopened = () => Stream.never
    const registry = yield* world.registryOver({
      who: ana,
      client: Struct.assign(client, {
        ImportActs: Struct.assign(client.ImportActs, { watch: unopened, events: unopened }),
        ImportStatus: Struct.assign(client.ImportStatus, { watch: unopened, events: unopened })
      })
    })
    yield* Effect.forEach(
      [() => registry.mount(followLiveReviewOf(importId)), () => registry.mount(importReviewOf(importId))],
      (mounted) => Effect.acquireRelease(Effect.sync(mounted), (release) => Effect.sync(release)),
      { concurrency: 1, discard: true }
    )
    yield* AtomRegistry.getResult(registry, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
    yield* AtomRegistry.toStream(registry, modelLookingOnlyOf(importId)).pipe(
      Stream.filter((lookingOnly) => !lookingOnly),
      Stream.take(1),
      Stream.runDrain
    )
    registry.set(
      liveReviewPressOf(importId),
      Act.cases.Row.make({
        type: "Row",
        step: "edit-with-no-live-read",
        row: "row-2",
        label: "Rename row 2",
        decision: ReviewDecision.make({ edits: { name: "Hex bolt" } })
      })
    )
    yield* world.drain
    const offered = yield* client.MySteps({ importId }).pipe(Effect.orDie)
    expect(offered.entries).toContainEqual(expect.objectContaining({ step: "edit-with-no-live-read", inForce: true }))
  })
)

const threeRows = StagedTable.make(
  Struct.assign(table, {
    rows: A.map([2, 3, 4], (rowNumber) => ({
      rowNumber,
      cells: [StagedCell.make({ text: `HB-${rowNumber}`, shown: O.none() })]
    }))
  })
)

it.effect(
  "after a reload the undo stack holds the three steps the server recorded, with nothing kept in the browser",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { writes, storage } = yield* installTabStorage()
    const world = yield* modelWorld({ importId, table: threeRows, owner: ana, members: [ana] })
    const before = yield* world.memberAs(ana)
    const steps = A.map(["first", "second", "third"], (step: string, at: number) => ({
      ...press,
      step,
      row: RowId.make(`row-${at + 2}`)
    }))
    yield* Effect.forEach(steps, (step) => before.DecideRow(step).pipe(Effect.andThen(world.drain)), {
      concurrency: 1,
      discard: true
    }).pipe(Effect.orDie)
    // The page after the reload: a new registry, and the stacks read only from the model's history.
    const reloaded = yield* world.registryAs(ana)
    const shown = yield* AtomRegistry.toStream(reloaded, liveReviewHistoryOf(importId).stacks).pipe(
      Stream.filter((history: ReviewHistory) => A.isReadonlyArrayNonEmpty(history.undo)),
      Stream.runHead,
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )
    expect(A.map(shown.undo, (step) => step.step)).toEqual(["third", "second", "first"])
    expect(shown.redo).toEqual([])
    expect([storage.length, writes]).toEqual([0, []])
  })
)

it.each([{ opening: 1 }, { madeOn: 1 }, { saw: 1 }, { sawUndone: 1 }, { sawGroup: 1 }, { redoes: O.some(1) }])(
  "keeps the row guard captured by a different view or a history redo (%o)",
  (changed) => {
    const first = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
    const next = QueuedReviewAct.make({
      commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
      command: DecideRow.Command.make({ ...press, ...changed })
    })
    expect(waitingReviewPress([ActSent.make({ act: first })], next)).toEqual(ActWaiting.make({ act: next }))
  }
)

it("a receipt advances only the waiting press linked to it, even after restoring the queue", () => {
  const original = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
  const later = QueuedReviewAct.make({
    commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
    command: DecideRow.Command.make({ ...press, step: "put-back", flags: "{}" })
  })
  const independent = QueuedReviewAct.make(
    Struct.assign(later, {
      commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63")
    })
  )
  const sending = [ActSent.make({ act: original })]
  const restored = resumeActs([...sending, waitingReviewPress(sending, later), ActWaiting.make({ act: independent })])
  const claimed = O.getOrThrow(sendNextAct(restored))
  const remaining = applyReviewReceipt(claimed.queue, claimed.act, 4)
  expect(remaining).toMatchObject([
    { act: original, change: 4, state: "Saved" },
    { act: { commandId: later.commandId, command: { saw: 4, sawGroup: 0, madeOn: 0, sawUndone: 0 } } },
    { act: independent }
  ])
  // Nothing was recorded: the act stays too, and no review's number says that it holds the act.
  const unchanged = applyReviewReceipt(claimed.queue, claimed.act, 0)
  expect(unchanged).toMatchObject([
    { act: original, change: 0, state: "Saved" },
    { act: { commandId: later.commandId } },
    { act: independent }
  ])
  expect(A.some(unchanged, isReadBack(4))).toBe(false)
})

it.effect(
  "a fresh untick and retick survive a colleague's rematch while the first accept is awaiting its reply",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    yield* installTabStorage()
    const file = yield* stage(textFile("First,Second\nA-1,B-2"))
    const world = yield* modelWorld({ importId, table: file, owner: ana, members: [ana, dana] })
    const sender = yield* world.memberAs(ana)
    const colleague = yield* world.memberAs(dana)
    const columns = (index: number) =>
      ColumnsText.encodeEffect({ ...fieldColumnsOf([]), sku: ColumnAt.make({ index }) }).pipe(Effect.orDie)
    const firstMapping = yield* columns(0)
    yield* sender
      .MatchColumn({ importId, columns: firstMapping, saw: 0, opening: 0, step: O.none() })
      .pipe(Effect.orDie)
    yield* world.drain

    const recorded = yield* Deferred.make<void>()
    const releaseReply = yield* Deferred.make<void>()
    const registry = yield* world.registryOver({
      who: ana,
      client: {
        ...sender,
        DecideRow: (...sent: Parameters<typeof sender.DecideRow>) =>
          sender.DecideRow(...sent).pipe(
            Effect.tap(() => world.drain),
            Effect.tap(() =>
              sent[0].step === "first-accept"
                ? Deferred.succeed(recorded, undefined).pipe(Effect.andThen(Deferred.await(releaseReply)))
                : Effect.void
            )
          )
      }
    })
    const read = importReviewOf(importId)
    yield* Effect.acquireRelease(
      Effect.sync(() => registry.mount(read)),
      (off) => Effect.sync(off)
    )
    yield* AtomRegistry.getResult(registry, read, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const toggle = ({ step, checked }: { readonly step: string; readonly checked: boolean }) =>
      registry.set(
        liveReviewPressOf(importId),
        Act.cases.Row.make({
          type: "Row",
          step,
          row: press.row,
          label: checked ? "Accept SKU" : "Untick SKU",
          decision: ReviewDecision.make({ accepted: checked ? ["sku"] : [] })
        })
      )
    const waitForPending = (count: number) =>
      AtomRegistry.toStream(registry, liveReviewWaitingOf(importId)).pipe(
        Stream.filter((waiting) => waiting === count),
        Stream.take(1),
        Stream.runDrain
      )

    toggle({ step: "first-accept", checked: true })
    yield* Deferred.await(recorded)
    const remapped = yield* columns(1)
    yield* colleague.MatchColumn({ importId, columns: remapped, saw: 1, opening: 0, step: O.none() }).pipe(Effect.orDie)
    yield* world.drain
    // The new matching reaches Review before the earlier request gets its reply.
    const fresh = yield* wholeReview({ client: sender, importId, atLeast: [] }).pipe(Effect.orDie)
    registry.set(read, fresh)
    expect(registry.get(modelMatchNoticesOf(importId))).toMatchObject([
      {
        key: "matching:2:sku:accept",
        text: "Dana matched SKU again: 1 accepted proposal was taken back, on row 2. Each row shows what it reads now, to decide again."
      }
    ])
    toggle({ step: "untick-on-new-match", checked: false })
    yield* waitForPending(2)
    toggle({ step: "retick-on-new-match", checked: true })
    yield* waitForPending(3)
    yield* Deferred.succeed(releaseReply, undefined)
    // A refused act also ends the wait so failures show the held lines and the persisted row.
    const settled = Atom.readable((get) => get(liveReviewWaitingOf(importId)) === get(liveReviewNotSavedOf(importId)))
    yield* AtomRegistry.toStream(registry, settled).pipe(Stream.filter(Boolean), Stream.take(1), Stream.runDrain)
    const final = yield* sender.ImportReview({ importId }).pipe(Effect.orDie)
    expect({ decisions: final.decisions, held: registry.get(liveReviewLinesOf(importId)) }).toMatchObject({
      decisions: [{ row: press.row, by: ana.id, decision: { accepted: ["sku"] } }]
    })
    expect(registry.get(liveReviewLinesOf(importId))).toEqual({})
  })
)

it.effect(
  "Save again keeps a row included when a colleague put it back after the leave-out reply was lost",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { storage } = yield* installTabStorage()
    const world = yield* staged
    const sender = yield* world.memberAs(ana)
    const colleague = yield* world.memberAs(dana)
    const retried = yield* Deferred.make<Effect.Success<ReturnType<typeof sender.DecideRow>>>()
    const registry = yield* world.registryOver({
      who: ana,
      client: {
        ...sender,
        DecideRow: (...sent: Parameters<typeof sender.DecideRow>) =>
          sender.DecideRow(...sent).pipe(Effect.tap((receipt) => Deferred.succeed(retried, receipt)))
      }
    })
    const read = importReviewOf(importId)
    yield* Effect.acquireRelease(
      Effect.sync(() => registry.mount(read)),
      (release) => Effect.sync(release)
    )
    const initial = yield* AtomRegistry.getResult(registry, read, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const tab = yield* Effect.fromOption(registry.get(thisTab)).pipe(Effect.orDie)
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab })
    const original = QueuedReviewAct.make({ commandId: firstId, command: DecideRow.Command.make(press) })
    const sent = yield* claimReviewAct({
      key,
      queue: [ActWaiting.make({ act: original })],
      storage: progressStorage(sharedStorage)
    }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
    // The host accepts the command. Its reply never clears the browser's saved send.
    const receipt = yield* sendQueuedReviewAct({ client: sender, act: sent.act }).pipe(Effect.orDie)
    yield* world.drain

    const leftOut = yield* colleague.ImportReview({ importId }).pipe(Effect.orDie)
    expect(leftOut.decisions).toMatchObject([{ row: press.row, by: ana.id, decision: { place: { kind: "LeftOut" } } }])
    const putBack = yield* queuePressOnReview({
      importId,
      commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
      read: leftOut,
      press: Act.cases.Row.make({
        type: "Row",
        step: "put-back-row-2",
        row: press.row,
        label: "Put back row 2",
        decision: ReviewDecision.make({ place: { kind: "Open" } })
      })
    }).pipe(Effect.orDie)
    yield* sendQueuedReviewAct({ client: colleague, act: putBack }).pipe(Effect.orDie)
    yield* world.drain
    const included = yield* colleague.ImportReview({ importId }).pipe(Effect.orDie)
    expect(included.progress).toEqual(initial.progress)
    expect(A.some(included.decisions, (entry) => entry.decision.place.kind === "LeftOut")).toBe(false)

    registry.set(retryLiveReviewOf(importId), undefined)
    const replayReceipt = yield* Deferred.await(retried)
    expect(replayReceipt).toEqual(receipt)
    yield* world.drain
    yield* AtomRegistry.toStream(registry, liveReviewWaitingOf(importId)).pipe(
      Stream.filter((waiting) => waiting === 0),
      Stream.take(1),
      Stream.runDrain
    )
    expect(storage.getItem(key)).toBeNull()
    const after = yield* sender.ImportReview({ importId }).pipe(Effect.orDie)
    expect(after.decisions).toEqual(included.decisions)
    expect(after.progress).toEqual(initial.progress)
    const recorded = yield* sender.ImportActs.list(importId).pipe(Effect.orDie)
    expect(recorded.entries).toHaveLength(2)
  })
)

it.effect(
  "a refused choice in this tab leaves the closed tab's alternative available on the Review screen",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { storage } = yield* installTabStorage()
    vi.stubGlobal("navigator", { locks: makeWebLocks().locks })
    const world = yield* staged
    const sender = yield* world.memberAs(ana)
    const colleague = yield* world.memberAs(dana)
    const denied = NotPermitted.make({ required: "editor" })
    const secondRefusal = yield* Deferred.make<void>()
    const registry = yield* world.registryOver({
      // Refused for the role she holds: one she held again would not be said as refused any more.
      who: Member.make(Struct.assign(ana, { role: "viewer" as const })),
      client: {
        ...sender,
        DecideRow: () => Deferred.succeed(secondRefusal, undefined).pipe(Effect.andThen(Effect.fail(denied)))
      }
    })
    const read = importReviewOf(importId)
    yield* Effect.acquireRelease(
      Effect.sync(() => registry.mount(read)),
      (release) => Effect.sync(release)
    )
    yield* colleague.DecideRow(press, { commandId: firstId }).pipe(Effect.orDie)
    yield* world.drain
    yield* AtomRegistry.getResult(registry, read, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const tab = yield* AtomRegistry.toStream(registry, thisTab).pipe(
      Stream.filter(O.isSome),
      Stream.map((id) => id.value),
      Stream.runHead,
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab })
    const closedKey = reviewQueueKey({
      organizationId,
      memberId: ana.id,
      importId,
      tab: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c69"
    })
    const localAct = QueuedReviewAct.make({
      commandId: undoId,
      command: DecideRow.Command.make({ ...press, step: "local-choice", flags: '{"edits":{"name":"Local name"}}' })
    })
    const closedAct = QueuedReviewAct.make({
      commandId: redoId,
      command: DecideRow.Command.make({ ...press, step: "closed-choice", flags: '{"edits":{"name":"Closed name"}}' })
    })
    const stale = yield* Effect.flip(attemptQueuedReviewAct({ client: sender, act: closedAct })).pipe(Effect.orDie)
    assertTrue(QueuedActRefused.is(stale))
    expect(stale.outcome).toBe("Held")
    const browser = progressStorage(sharedStorage)
    const refused = ActNotSaved.make({
      act: localAct,
      refusal: O.some(QueuedActRefused.make({ outcome: "NotSaved", rejection: denied }))
    })
    const localSaved = yield* saveReviewQueue({ key, storage: browser, queue: O.some([refused]) }).pipe(Effect.orDie)
    expect(localSaved).toBe(true)
    const closedSaved = yield* saveReviewQueue({
      key: closedKey,
      storage: browser,
      queue: O.some([ActHeld.make({ act: closedAct, refusal: O.some(stale) })])
    }).pipe(Effect.orDie)
    expect(closedSaved).toBe(true)

    registry.set(retryLiveReviewOf(importId), undefined)
    const lines = liveReviewLinesOf(importId)
    yield* AtomRegistry.toStream(registry, lines).pipe(
      Stream.filter((rows) => O.exists(R.get(rows, press.row), (line) => line.sides.length === 2)),
      Stream.take(1),
      Stream.runDrain
    )
    const actions = () =>
      A.flatMap(
        lineGroups({ lines: registry.get(lines), canDecide: true, words: registry.get(readerWording) }),
        (group) => A.flatMap(group.lines, (line) => line.actions)
      )
    const before = actions()
    expect(storage.getItem(closedKey)).toBeNull()
    const keepLocal = yield* Effect.fromOption(
      A.findFirst(before, (button) => button.label === "Keep this tab's")
    ).pipe(Effect.orDie)
    registry.set(settleLiveReviewOf(importId), [LinePick.make({ rowId: press.row, keep: keepLocal.keep })])
    yield* Deferred.await(secondRefusal)
    yield* AtomRegistry.toStream(registry, lines).pipe(
      Stream.filter((rows) =>
        O.exists(R.get(rows, press.row), (line) => A.some(line.sides, (side) => O.isSome(side.refused)))
      ),
      Stream.take(1),
      Stream.runDrain
    )
    const kept = yield* restoreReviewQueue({ key, storage: browser }).pipe(
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )
    expect({
      choicesBefore: A.map(before, (button) => button.label),
      choicesAfter: A.map(actions(), (button) => button.label),
      savedCommands: A.map(kept, (entry) => entry.act.commandId)
    }).toMatchObject({
      choicesBefore: expect.arrayContaining(["Keep this tab's", "Use the closed tab's"]),
      choicesAfter: expect.arrayContaining(["Keep this tab's", "Use the closed tab's"]),
      savedCommands: [localAct.commandId, closedAct.commandId]
    })
  })
)

it.effect(
  "a decision refused for the role says the role held and whom to ask, and Save again is offered only for one whose reply was lost",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    yield* installTabStorage()
    const world = yield* modelWorld({ importId, table: threeRows, owner: ana, members: [ana] })
    const sender = yield* world.memberAs(ana)
    const denied = NotPermitted.make({ required: "editor" })
    const lost = RpcClientError.RpcClientError.make({
      reason: RpcClientError.RpcClientDefect.make({ message: "The reply to DecideRow was lost", cause: undefined })
    })
    const registry = yield* world.registryOver({
      // The page knows her role is a viewer's, so the refusal can name it.
      who: Member.make(Struct.assign(ana, { role: "viewer" as const })),
      client: { ...sender, DecideRow: ({ row }) => Effect.fail(row === press.row ? denied : lost) }
    })
    const read = importReviewOf(importId)
    yield* Effect.acquireRelease(
      Effect.sync(() => registry.mount(read)),
      (release) => Effect.sync(release)
    )
    yield* AtomRegistry.getResult(registry, read, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const offers: Array<number> = []
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        registry.subscribe(liveReviewNotSavedOf(importId), (count) => offers.push(count), { immediate: true })
      ),
      (release) => Effect.sync(release)
    )
    const leaveOut = (row: string) =>
      registry.set(
        liveReviewPressOf(importId),
        Act.cases.Row.make({
          type: "Row",
          step: `leave-out-${row}`,
          row,
          label: "Leave out a row",
          decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
        })
      )

    leaveOut(press.row)
    yield* AtomRegistry.toStream(registry, liveReviewLinesOf(importId)).pipe(
      Stream.filter((rows) =>
        O.exists(R.get(rows, press.row), (line) => A.some(line.sides, (side) => O.isSome(side.refused)))
      ),
      Stream.take(1),
      Stream.runDrain
    )
    expect(offers).toEqual([0])
    const refusedRow = yield* Effect.fromOption(R.get(registry.get(liveReviewLinesOf(importId)), press.row)).pipe(
      Effect.orDie
    )
    expect(A.map(refusedRow.sides, (side) => side.refused)).toEqual([
      O.some("Row 2. You are a viewer in Prairie. This needs the editor role: ask an admin there.")
    ])

    // Its reply is lost, so the tab stops sending with both decisions kept: only this one can still be saved.
    leaveOut("row-3")
    yield* AtomRegistry.toStream(registry, liveReviewNotSavedOf(importId)).pipe(
      Stream.filter((count) => count > 0),
      Stream.take(1),
      Stream.runDrain
    )
    expect(offers).toEqual([0, 1])
    expect(registry.get(liveReviewWaitingOf(importId))).toBe(2)
  })
)

it.effect.each(["rematch", "put-back"] as const)(
  "settles a waiting row after a colleague's %s without blaming another decision or blocking Import",
  Effect.fnUntraced(function* (change): Effect.fn.Return<void, never, Scope.Scope> {
    const { storage } = yield* installTabStorage()
    const file = yield* stage(textFile("First,Second\nA-1,B-2"))
    const world = yield* modelWorld({ importId, table: file, owner: ana, members: [ana, dana] })
    const sender = yield* world.memberAs(ana)
    const colleague = yield* world.memberAs(dana)
    const columns = (index: number) =>
      ColumnsText.encodeEffect({
        ...fieldColumnsOf([]),
        sku: ColumnAt.make({ index })
      }).pipe(Effect.orDie)
    const first = yield* columns(0)
    yield* sender.MatchColumn({ importId, columns: first, saw: 0, opening: 0, step: O.none() }).pipe(Effect.orDie)
    if (change === "put-back") {
      yield* sender.DecideRow({ ...press, madeOn: 1 }, { commandId: firstId }).pipe(Effect.orDie)
    }
    yield* world.drain
    const before = yield* sender.ImportReview({ importId }).pipe(Effect.orDie)
    const local = Act.cases.Row.make({
      type: "Row",
      step: "waiting-decision",
      row: press.row,
      label: "Answer row 2",
      decision:
        change === "rematch"
          ? ReviewDecision.make({ accepted: ["sku"], edits: { name: "Ana's edit" } })
          : ReviewDecision.make({ place: { kind: "Open" } })
    })
    const act = yield* queuePressOnReview({ importId, read: before, commandId: undoId, press: local }).pipe(
      Effect.orDie
    )
    const sent = yield* Deferred.make<void>()
    const registry = yield* world.registryOver({
      who: ana,
      client: {
        ...sender,
        DecideRow: (...args: Parameters<typeof sender.DecideRow>) =>
          sender.DecideRow(...args).pipe(
            Effect.tap(() => world.drain),
            Effect.ensuring(Deferred.succeed(sent, undefined))
          )
      }
    })
    const tab = yield* Effect.fromOption(registry.get(thisTab)).pipe(Effect.orDie)
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab })
    yield* claimReviewAct({ key, queue: [ActWaiting.make({ act })], storage: progressStorage(sharedStorage) }).pipe(
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )

    if (change === "rematch") {
      const second = yield* columns(1)
      yield* colleague.MatchColumn({ importId, columns: second, saw: 1, opening: 0, step: O.none() }).pipe(Effect.orDie)
    } else {
      const putBack = yield* queuePressOnReview({
        importId,
        read: before,
        commandId: redoId,
        press: Act.cases.Row.make({ ...local, step: "colleague-put-back", label: "Put back row 2" })
      }).pipe(Effect.orDie)
      yield* sendQueuedReviewAct({ client: colleague, act: putBack }).pipe(Effect.orDie)
    }
    yield* world.drain

    // Open the actual Review subscription. It restores this send and reads the new model state.
    yield* Effect.acquireRelease(
      Effect.sync(() => registry.mount(followLiveReviewOf(importId))),
      (off) => Effect.sync(off)
    )
    const cleared = yield* Deferred.await(sent).pipe(
      Effect.andThen(
        AtomRegistry.toStream(registry, liveReviewWaitingOf(importId)).pipe(
          Stream.filter((n) => n === 0),
          Stream.take(1),
          Stream.runDrain
        )
      ),
      Effect.timeoutOption("15 seconds"),
      TestClock.withLive
    )
    const sendFinished = yield* Deferred.isDone(sent)
    expect({
      sendFinished,
      queueCleared: O.isSome(cleared),
      ready: registry.get(liveReviewReadyOf(importId)),
      lines: registry.get(liveReviewLinesOf(importId)),
      notSaved: registry.get(liveReviewNotSavedOf(importId)),
      stored: storage.getItem(key)
    }).toEqual({ sendFinished: true, queueCleared: true, ready: true, lines: {}, notSaved: 0, stored: null })
    const final = yield* sender.ImportReview({ importId }).pipe(Effect.orDie)
    if (change === "rematch") {
      expect(final.decisions).toMatchObject([
        { row: press.row, by: ana.id, decision: { accepted: [], edits: { name: "Ana's edit" } } }
      ])
    } else {
      expect(A.some(final.decisions, (entry) => entry.decision.place.kind === "LeftOut")).toBe(false)
    }
  })
)

it.effect(
  "a save refused before the reopened read arrives stays in storage and can be chosen on Review",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    yield* installTabStorage()
    const world = yield* staged
    const sender = yield* world.memberAs(ana)
    const colleague = yield* world.memberAs(dana)
    const planId = "confirm-one-left-out"
    yield* world.server
      .ConfirmImport({
        importId,
        planId,
        seen: 0,
        planAt: 0,
        shown: "one left out",
        plan: "one left out",
        created: 0,
        updated: 0,
        already: 0,
        notImported: 1
      })
      .pipe(Effect.orDie)
    yield* world.server
      .MarkItemsWritten({ importId, plan: planId, created: 0, updated: 0, skipped: [] })
      .pipe(Effect.orDie)
    yield* world.drain
    yield* sender.ReopenImport({ importId, seen: 1 }).pipe(Effect.orDie)
    yield* world.drain

    // The page that saved the pending command saw the reopening. The page restoring it has read nothing yet.
    const prior = yield* sender.ImportReview({ importId }).pipe(Effect.orDie)
    const act = yield* queuePressOnReview({
      importId,
      commandId: firstId,
      read: prior,
      press: Act.cases.Row.make({
        type: "Row",
        step: "saved-leave-out",
        row: press.row,
        label: "Leave out row 2",
        decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
      })
    }).pipe(Effect.orDie)
    const edit = yield* queuePressOnReview({
      importId,
      commandId: undoId,
      read: prior,
      press: Act.cases.Row.make({
        type: "Row",
        step: "colleague-edit",
        row: press.row,
        label: "Rename row 2",
        decision: ReviewDecision.make({ edits: { name: "Dana's name" } })
      })
    }).pipe(Effect.orDie)
    yield* sendQueuedReviewAct({ client: colleague, act: edit }).pipe(Effect.orDie)
    yield* world.drain

    const requested = yield* Deferred.make<void>()
    const deliver = yield* Deferred.make<void>()
    const registry = yield* world.registryOver({
      who: ana,
      client: {
        ...sender,
        ImportReview: (...args: Parameters<typeof sender.ImportReview>) =>
          Deferred.succeed(requested, undefined).pipe(
            Effect.andThen(Deferred.await(deliver)),
            Effect.andThen(sender.ImportReview(...args))
          ),
        DecideRow: (...args: Parameters<typeof sender.DecideRow>) =>
          sender.DecideRow(...args).pipe(Effect.tap(() => world.drain))
      }
    })
    const read = importReviewOf(importId)
    yield* Effect.acquireRelease(
      Effect.sync(() => registry.mount(read)),
      (off) => Effect.sync(off)
    )
    yield* Deferred.await(requested)
    const tab = yield* Effect.fromOption(registry.get(thisTab)).pipe(Effect.orDie)
    const key = reviewQueueKey({ organizationId, memberId: ana.id, importId, tab })
    const browser = progressStorage(sharedStorage)
    yield* claimReviewAct({ key, queue: [ActWaiting.make({ act })], storage: browser }).pipe(
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )
    registry.set(retryLiveReviewOf(importId), undefined)
    yield* AtomRegistry.toStream(registry, liveReviewNotSavedOf(importId)).pipe(
      Stream.filter((count) => count === 1),
      Stream.take(1),
      Stream.runDrain
    )
    const saved = yield* restoreReviewQueue({ key, storage: browser }).pipe(
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )
    expect(saved).toHaveLength(1)
    const held = yield* Effect.fromOption(A.findFirst(saved, ReviewActEntry.guards.Held)).pipe(Effect.orDie)
    expect(held.act.commandId).toBe(firstId)
    const refusal = yield* Effect.fromOption(held.refusal).pipe(Effect.orDie)
    expect(refusal.outcome).toBe("Held")
    const decided = yield* DecideRow.DecidedSince.decodeUnknownEffect(refusal.rejection).pipe(Effect.orDie)
    expect(decided.by).toBe(dana.id)
    expect(AsyncResult.value(registry.get(read))).toEqual(O.none())
    expect(registry.get(liveReviewLinesOf(importId))).toEqual({})

    yield* Deferred.succeed(deliver, undefined)
    const fresh = yield* AtomRegistry.getResult(registry, read, { suspendOnWaiting: true }).pipe(Effect.orDie)
    expect(fresh.opening).toBe(prior.opening)
    expect(fresh.decisions).toMatchObject([{ row: press.row, by: dana.id }])
    const lines = registry.get(liveReviewLinesOf(importId))
    const line = yield* Effect.fromOption(R.get(lines, press.row)).pipe(Effect.orDie)
    expect(line.sides).toHaveLength(1)
    const groups = lineGroups({ lines, canDecide: true, words: registry.get(readerWording) })
    const actions = A.flatMap(groups, (group) => A.flatMap(group.lines, (entry) => entry.actions))
    const mine = yield* Effect.fromOption(A.findFirst(actions, (button) => button.label === "Use mine")).pipe(
      Effect.orDie
    )
    registry.set(settleLiveReviewOf(importId), [LinePick.make({ rowId: press.row, keep: mine.keep })])
    yield* AtomRegistry.toStream(registry, liveReviewWaitingOf(importId)).pipe(
      Stream.filter((n) => n === 0),
      Stream.take(1),
      Stream.runDrain
    )
    const after = yield* sender.ImportReview({ importId }).pipe(Effect.orDie)
    expect(after.decisions).toMatchObject([{ row: press.row, by: ana.id, decision: { place: { kind: "LeftOut" } } }])
  })
)
