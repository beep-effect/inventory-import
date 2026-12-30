/**
 * A held act's refusal survives the tab's kept queue: read back after a reload, it is the class the model sent, and
 * the act is retried as it would have been before the reload.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { matchingOf } from "@inventory/catalog-domain/Delivery/ReviewBasis.rules"
import { MatchedSince, ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import { GroupedAfter, UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import { retryQueuedReviewAct } from "@inventory/catalog-web/Draft/RetryQueuedReviewAct.rules"
import { QueuedActRefused } from "@inventory/catalog-web/Draft/SendQueuedReviewAct.rules"
import { Outcome } from "@inventory/catalog-web/Draft/values/Outcome.value"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { Retry, RetrySend } from "@inventory/catalog-web/Draft/values/Retry.value"
import { ActHeld, ReviewActEntry } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { StoredReviewQueue } from "@inventory/catalog-web/Draft/values/StoredReviewQueue.value"
import { MemberId, OrganizationId, RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { modelWorld } from "../support/modelWorld.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const organizationId = OrganizationId.make("org_prairie")
const ana = Member.make({
  id: MemberId.make("mem_ana"),
  name: "Ana",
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
const anyId = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c6f")

/** A retry's decision without the fresh id a resend is given, so two decisions on the same act compare. */
const withoutFreshId = (retry: Retry): Retry =>
  Retry.match(retry, {
    Hold: (hold): Retry => hold,
    Drop: (drop): Retry => drop,
    Send: ({ act }): Retry => RetrySend.make({ act: QueuedReviewAct.make(Struct.assign(act, { commandId: anyId })) })
  })

/** The refusals the entries hold, in order. */
const refusalsOf = (entries: ReadonlyArray<ReviewActEntry>): ReadonlyArray<QueuedActRefused> =>
  A.getSomes(A.map(A.filter(entries, ReviewActEntry.isRefused), (entry) => entry.refusal))

it.effect(
  "a held act's refusal comes back from the kept queue as its class, and is retried as before the reload",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const world = yield* modelWorld({ importId, table, owner: ana, members: [ana] })
    const client = yield* world.memberAs(ana)
    const read = yield* client.ImportReview({ importId }).pipe(Effect.orDie)
    const rowUndo = UndoRowStep.Command.make({
      importId,
      row: RowId.make("row-2"),
      undo: 1,
      step: "undo-row-2",
      sawGroup: read.lastGroup,
      covered: false,
      madeOn: matchingOf(read),
      sawUndone: 0,
      opening: read.opening,
      next: noLevel,
      below: ""
    })
    const groupUndo = UndoGroup.Command.make({
      importId,
      step: "undo-group",
      undo: 1,
      opening: read.opening,
      seen: read.place.change
    })
    const queue = [
      // An undo the read has not caught up with yet: the act stays held.
      ActHeld.make({
        act: QueuedReviewAct.make({
          commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
          command: rowUndo
        }),
        refusal: O.some(
          QueuedActRefused.make({
            outcome: Outcome.Enum.HeldThenSentAgain,
            rejection: UndoneSince.make({ by: "mem_dana", change: read.place.change + 1 })
          })
        )
      }),
      // A matching the read has not caught up with yet: the act stays held.
      ActHeld.make({
        act: QueuedReviewAct.make({
          commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
          command: rowUndo
        }),
        refusal: O.some(
          QueuedActRefused.make({
            outcome: Outcome.Enum.HeldThenSentAgain,
            rejection: MatchedSince.make({ matching: matchingOf(read) + 1 })
          })
        )
      }),
      // The later group is in the read and is no longer in force: the undo is sent again.
      ActHeld.make({
        act: QueuedReviewAct.make({
          commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63"),
          command: groupUndo
        }),
        refusal: O.some(
          QueuedActRefused.make({
            outcome: Outcome.Enum.StaysUntil,
            rejection: GroupedAfter.make({ last: read.place.change })
          })
        )
      })
    ]

    const text = yield* StoredReviewQueue.FromJson.encodeEffect(O.some(queue)).pipe(Effect.orDie)
    const reloaded = yield* StoredReviewQueue.FromJson.decodeEffect(text).pipe(Effect.orDie)
    const restored = yield* Effect.fromOption(reloaded).pipe(Effect.orDie)
    expect(restored).toEqual(queue)

    const kept = refusalsOf(queue)
    const back = refusalsOf(restored)
    expect(back).toHaveLength(3)
    const [undone, matched, grouped] = A.map(back, (refusal) => refusal.rejection)
    assertTrue(UndoneSince.is(undone))
    assertTrue(MatchedSince.is(matched))
    assertTrue(GroupedAfter.is(grouped))

    const decided = A.zip(
      A.zip(
        A.map(queue, (entry) => entry.act),
        kept
      ),
      back
    )
    const before = yield* Effect.forEach(
      decided,
      ([[act, refusal]]) =>
        retryQueuedReviewAct({ client, act, refusal, read }).pipe(Effect.map(withoutFreshId), Effect.orDie),
      { concurrency: 1 }
    )
    const after = yield* Effect.forEach(
      decided,
      ([[act], refusal]) =>
        retryQueuedReviewAct({ client, act, refusal, read }).pipe(Effect.map(withoutFreshId), Effect.orDie),
      { concurrency: 1 }
    )
    expect(A.map(before, (retry) => retry.kind)).toEqual(["Hold", "Hold", "Send"])
    expect(after).toEqual(before)
  })
)

it.effect(
  "a kept refusal no command declares still loads, as the data it was kept as",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const act =
      `{"commandId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61","command":{"_tag":"UndoGroup",` +
      `"importId":"${importId}","step":"one-group","undo":2,"opening":0,"seen":3}}`
    // The first was kept as a newer model sent it; the second as a tab before this one kept a declared rejection.
    const onDisk =
      `[{"state":"Held","act":${act},"refusal":{"_tag":"QueuedActRefused","outcome":"Held",` +
      `"rejection":{"_tag":"SomethingNewer","note":"a refusal this tab does not know"}}},` +
      `{"state":"Held","act":${act},"refusal":{"_tag":"QueuedActRefused","outcome":"PressAgain",` +
      `"rejection":{"_tag":"ReviewMovedOn","last":4}}}]`
    const reloaded = yield* StoredReviewQueue.FromJson.decodeEffect(onDisk)
    const restored = yield* Effect.fromOption(reloaded).pipe(Effect.orDie)
    const [unknown, declared] = A.map(refusalsOf(restored), (refusal) => refusal.rejection)
    expect(unknown).not.toBeInstanceOf(Error)
    expect(unknown).toMatchObject({ note: "a refusal this tab does not know" })
    assertTrue(ReviewMovedOn.is(declared))
    expect(declared).toMatchObject({ last: 4 })
  })
)
