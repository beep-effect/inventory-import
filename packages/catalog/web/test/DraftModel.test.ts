/**
 * The two tabs' model client and the delivery order the draft's screen tests can control.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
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
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { catalogModel } from "@inventory/catalog-web/Catalog"
import { forgetReads } from "@inventory/client/Api"
import { MemberId, OrganizationId, RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { QueuedReviewAct, ReviewActEntry } from "../src/internal/QueuedReviewAct.schema.ts"
import { acknowledgeAct, resumeActs, sendNextAct } from "../src/internal/reviewActQueue.ts"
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
    const first = yield* sendNextAct([ReviewActEntry.make({ act, state: "waiting" })]).pipe(
      Effect.fromOption,
      Effect.orDie
    )
    const sent = yield* sendQueuedReviewAct({ client: one, act: first.act }).pipe(Effect.orDie)
    const behind = yield* two.ImportActs.list(importId).pipe(Effect.orDie)
    expect(behind.entries).toEqual([])
    const replay = yield* pipe(first.queue, resumeActs, sendNextAct, Effect.fromOption, Effect.orDie)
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
