/**
 * Exercises Confirm while the draft-row projection is behind the import record. The test holds back a row undo,
 * then releases it. The handler must build its plan from the projected rows at the latest change. A plan
 * from an earlier change is refused with `PlanBehind`.
 *
 * **Details**
 *
 * For a group action, both omitted rows must be absent from the plan. The memory host delivers both events in
 * one batch, so this case covers waiting for that batch. The projection tests cover delivery of individual events.
 * The handler waits on the last change actually stored by `DraftRows`.
 *
 * decision: 2026-11-30-a-confirm-before-a-group-s-rows-is-tested-as-built
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import type { AtLeastInput } from "@alchemy.run/domain/Query"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { PlanBehind } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, heldStores, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { recorded, statusOf } from "./support/model.ts"
import { upload } from "./support/upload.ts"

const host = heldStores()
const headers = R.singleton(actingAsHeader, "mem_marcus")

/** Where the import's rows are, as `DraftRows` last wrote them, and the plans staged for it. */
class Written extends S.Opaque<Written, { readonly brand: unique symbol }>()(
  S.Struct({ change: S.Int, plans: S.Int, planAt: S.NullOr(S.Int) }).annotate({
    description: "The change the import's rows are written up to, how many plans are staged, and the last one's change"
  })
) {}

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ importId: S.String }).annotate({ description: "The import a read names" })
) {}

const writtenOf = Effect.fn("test.writtenOf")(function* (
  importId: ImportId
): Effect.fn.Return<ReadonlyArray<Written>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: Asked,
    Result: Written,
    execute: (asked) => sql`SELECT draftChange AS change,
        (SELECT COUNT(*) FROM confirmPlan WHERE importId = ${asked.importId}) AS plans,
        (SELECT MAX(planAt) FROM confirmPlan WHERE importId = ${asked.importId}) AS planAt
      FROM importDraft WHERE id = ${asked.importId}`
  })(Asked.make({ importId }))
})

/** A read of the database, which lets the server's polls and the host's deliveries run between a test's steps. */
const tick = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`SELECT 1`.pipe(Effect.orDie)
})

/** How many of the import's own events `DraftRows` wrote facts of, and how many of its groups' acts. */
class Facts extends S.Opaque<Facts, { readonly brand: unique symbol }>()(
  S.Struct({ ofImport: S.Int, ofGroups: S.Int }).annotate({
    description: "The import's events and its groups' acts whose facts DraftRows wrote"
  })
) {}

const factsOf = Effect.fn("test.factsOf")(function* (
  importId: ImportId
): Effect.fn.Return<ReadonlyArray<Facts>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: Asked,
    Result: Facts,
    execute: (asked) => sql`SELECT
        (SELECT COUNT(DISTINCT seq) FROM importDraftFact
          WHERE importId = ${asked.importId} AND stream LIKE 'Import/%') AS ofImport,
        (SELECT COUNT(DISTINCT stream || ':' || seq) FROM importDraftFact
          WHERE importId = ${asked.importId} AND stream LIKE 'Group/%') AS ofGroups`
  })(Asked.make({ importId }))
})

/**
 * Runs `effect` while the clock moves on by the handler's poll (25 ms) at a time, with a read of the database between,
 * so the server's polls and the host's deliveries land between the steps.
 */
const delivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.forever))

/** What an act sent to the model answers: its change, and the receipt a read waits for. */
interface Acted {
  readonly change: number
  readonly commits: AtLeastInput
}

/** Row 2 left out, sent to the model as the screen sends an act and not waited for in the rows. */
const decideRowTwo = Effect.fn("test.decideRowTwo")(function* (
  importId: ImportId
): Effect.fn.Return<Acted, S.SchemaError, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const flags = yield* FlagsText.encodeEffect(RowDecision.fromFlags({ out: true }))
  const decided = yield* member
    .DecideRow(
      {
        importId,
        row: RowId.make("row-2"),
        step: "leave-out-2",
        sawGroup: 0,
        covered: false,
        asItReads: false,
        opening: 0,
        saw: 0,
        sawUndone: 0,
        flags,
        madeOn: 0,
        label: "Leave out row 2",
        redoes: O.none(),
        notice: ""
      },
      { headers }
    )
    .pipe(Effect.orDie)
  return { change: decided.reply.change, commits: decided.commits }
})

/** Row 2 left out and written to the import's rows. Its change, as the model answers it. */
const leaveOutRowTwo = Effect.fn("test.leaveOutRowTwo")(function* (
  importId: ImportId
): Effect.fn.Return<number, S.SchemaError, Models | Scope.Scope> {
  const decided = yield* decideRowTwo(importId)
  const models = yield* Models
  const member = yield* models.catalogMember
  yield* member.ImportReview({ importId }, { atLeast: decided.commits, headers }).pipe(Effect.orDie)
  return decided.change
})

/** Rows 2 and 3 left out as one group, sent to the model as the screen sends a group's act. */
const leaveOutGroup = Effect.fn("test.leaveOutGroup")(function* (
  importId: ImportId
): Effect.fn.Return<Acted, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const decided = yield* member
    .DecideGroup(
      {
        importId,
        step: "leave-out-2-and-3",
        opening: 0,
        seen: 0,
        madeOn: 0,
        patch: '[{"kind":"leaveOut"}]',
        rows: '[["row-2","row-3"]]',
        count: 2,
        label: "2 rows",
        redoes: O.none(),
        notice: ""
      },
      { headers }
    )
    .pipe(Effect.orDie)
  return { change: decided.reply.change, commits: decided.commits }
})

type PressErrors =
  | S.SchemaError
  | SqlError.SqlError
  | FileProblem
  | Forbidden
  | NotSignedIn
  | StorageUnavailable
  | UploadNotFound
  | ImportNotFound
  | AlreadyImported
  | DraftBusy
  | RevisionAhead
  | DecisionsInConfirm
  | DraftMoved
  | AcceptsTakenBack
  | BadRequestProblem
  | RequestRejected
  | InternalServerErrorProblem
  | CrossSiteRequest
  | HttpClientError

layer(testAppOn(host.models))("Confirm while the import's rows are behind its record, on D1", (it) => {
  it.effect(
    "pressed one act ahead of the rows, it waits until they are written and builds its plan at the import's last change",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PressErrors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(marcus))
      const opened: ImportView = yield* delivering(
        client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      )
      // What the screen shows before any act: what a confirm would do once row 2 is left out and put back.
      const shown = pressOf(opened.press).shown

      // Row 2 left out and written; then its undo, recorded and held back from the rows.
      const decided = yield* delivering(leaveOutRowTwo(staged.id))
      yield* host.draftRows.close
      const models = yield* Models
      const member = yield* models.catalogMember
      const undone = yield* member
        .UndoRowStep(
          {
            importId: staged.id,
            row: RowId.make("row-2"),
            undo: decided,
            step: "undo-2",
            sawGroup: 0,
            covered: false,
            madeOn: 0,
            sawUndone: 0,
            opening: 0,
            next: noLevel,
            below: ""
          },
          { headers }
        )
        .pipe(Effect.orDie)
      expect([decided, undone.reply.change]).toEqual([1, 2])
      const behind = yield* writtenOf(staged.id)
      expect(behind).toEqual([Written.make({ change: 1, plans: 0, planAt: null })])

      // Pressed by a screen that has both changes, its own acts': the handler waits for the rows.
      const press = yield* Effect.forkChild(
        client.imports
          .commit({
            params: { id: staged.id },
            payload: ConfirmRequest.make({
              commandId: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
              seen: undone.reply.change,
              shown,
              revision: opened.revision,
              madeOn: {},
              set: {},
              clear: []
            })
          })
          .pipe(marcus)
      )
      // A second of the handler's polls, nothing delivered: no plan is staged and nothing is confirmed.
      yield* TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.repeat({ times: 40 }))
      const waiting = yield* writtenOf(staged.id)
      expect(waiting).toEqual([Written.make({ change: 1, plans: 0, planAt: null })])

      // Delivered: the rows catch up, and the plan is built at the import's last change and confirmed.
      yield* host.draftRows.open
      const confirmed = yield* press.pipe(Fiber.join, delivering)
      expect(confirmed.status).toBe("Imported")
      const written = yield* writtenOf(staged.id)
      expect(written).toEqual([Written.make({ change: 3, plans: 1, planAt: 2 })])
      const events = yield* delivering(recorded({ importId: staged.id, memberId: "mem_marcus" }))
      expect(
        A.take(
          A.map(events, (event) => event.tag),
          4
        )
      ).toEqual(["ImportStaged", "ActCounted", "ActCounted", "ImportConfirmed"])
    })
  )

  it.effect(
    "a plan built at an earlier change than the import's last is refused PlanBehind, and nothing is recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PressErrors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean_2.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(marcus))
      const decided = yield* delivering(leaveOutRowTwo(staged.id))
      const opened = yield* delivering(
        client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      )
      const { shown } = pressOf(opened.press)
      const models = yield* Models
      const server = yield* models.catalogServer
      const refused = yield* server
        .ConfirmImport(
          {
            planId: SecureRandom.uuidV4Unsafe(),
            importId: staged.id,
            seen: decided,
            planAt: decided - 1,
            shown,
            plan: shown,
            created: 24,
            updated: 0,
            already: 0,
            notImported: 1
          },
          { commandId: SecureRandom.uuidV4Unsafe(), headers }
        )
        .pipe(Effect.flip, Effect.orDie)
      expect(PlanBehind.is(refused) ? [refused._tag, refused.last] : refused).toEqual(["PlanBehind", decided])
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.map(events, (event) => event.tag)).toEqual(["ImportStaged", "ActCounted"])
    })
  )

  it.effect(
    "a group's rows held back, it waits until they are written and builds its plan with the group's rows in it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PressErrors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const models = yield* Models
      const member = yield* models.catalogMember

      // The same file with the same group left out, written as it comes: what the screen shows once it has the act.
      const reference = yield* delivering(
        upload({ client, table: yield* stage(new File([clean], "items_clean_3.csv")) }).pipe(marcus)
      )
      const shownAfter = yield* delivering(leaveOutGroup(reference.id))
      yield* delivering(
        member.ImportReview({ importId: reference.id }, { atLeast: shownAfter.commits, headers }).pipe(Effect.orDie)
      )
      const referenceView = yield* delivering(
        client.imports.get({ query: { row: [] }, params: { id: reference.id } }).pipe(marcus)
      )
      const pictured = pressOf(referenceView.press)
      expect(pictured.seen).toBe(1)

      // The import: the group's act recorded, and what `DraftRows` writes of it held back.
      const staged = yield* delivering(
        upload({ client, table: yield* stage(new File([clean], "items_clean_4.csv")) }).pipe(marcus)
      )
      yield* host.groupRows.close
      const decided = yield* leaveOutGroup(staged.id)
      expect(decided.change).toBe(1)
      yield* TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.repeat({ times: 10 }))
      const behind = yield* writtenOf(staged.id)
      expect(behind).toEqual([Written.make({ change: 0, plans: 0, planAt: null })])
      // Only the staging is written. The memory host hands `GroupDecided` and `GroupCounted` to `DraftRows` in one
      // batch, the group's rows first, so the import's count of the act waits with them.
      const counted = yield* factsOf(staged.id)
      expect(counted).toEqual([Facts.make({ ofImport: 1, ofGroups: 0 })])

      // Pressed by a screen that has the group's act: the handler waits for the group's rows.
      const press = yield* Effect.forkChild(
        client.imports
          .commit({
            params: { id: staged.id },
            payload: ConfirmRequest.make(
              {
                commandId: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
                seen: decided.change,
                shown: pictured.shown,
                revision: staged.revision,
                madeOn: {},
                set: {},
                clear: []
              },
              { disableChecks: true }
            )
          })
          .pipe(marcus)
      )
      yield* TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.repeat({ times: 40 }))
      const waiting = yield* writtenOf(staged.id)
      expect(waiting).toEqual([Written.make({ change: 0, plans: 0, planAt: null })])

      // Written: the plan is built at the group's change, rows 2 and 3 left out of it, the other 23 imported (made, or
      // already there when an earlier case of this file confirmed the same sample).
      yield* host.groupRows.open
      const confirmed = yield* press.pipe(Fiber.join, delivering)
      expect(confirmed.status).toBe("Imported")
      const written = yield* writtenOf(staged.id)
      expect(written).toEqual([Written.make({ change: 2, plans: 1, planAt: 1 })])
      const brought = yield* factsOf(staged.id)
      expect(brought).toEqual([Facts.make({ ofImport: 3, ofGroups: 1 })])
      const status = yield* statusOf({ importId: staged.id, memberId: "mem_marcus" })
      const imported = O.filter(status, ImportState.guards.Imported)
      expect(O.map(imported, (one) => [one.created + one.already, one.updated, one.notImported])).toEqual(
        O.some([23, 0, 2])
      )
    })
  )
  it.effect(
    "a review read with a decision's receipt waits for the rows, then holds that decision at the act's change",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PressErrors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(new File([clean], "items_clean_5.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(as("mem_marcus")))
      const models = yield* Models
      const member = yield* models.catalogMember

      // Row 2 left out: recorded, and held back from the rows.
      yield* host.draftRows.close
      const decided = yield* decideRowTwo(staged.id)
      const read = yield* Effect.forkChild(
        member.ImportReview({ importId: staged.id }, { atLeast: decided.commits, headers }).pipe(Effect.orDie)
      )
      yield* TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.repeat({ times: 10 }))
      const meanwhile = yield* Effect.sync(() => read.pollUnsafe())
      expect(meanwhile).toBeUndefined()

      // Written: the answer holds the decision, at the change the act was given.
      yield* host.draftRows.open
      const review = yield* read.pipe(Fiber.join, delivering)
      expect([decided.change, review.place.change]).toEqual([1, 1])
      expect(review.decisions).toEqual([
        DecisionRow.make({
          row: RowId.make("row-2"),
          decision: RowDecision.fromFlags({ out: true }),
          holds: 1,
          by: "mem_marcus"
        })
      ])
    }, Effect.ensuring(host.draftRows.open))
  )
})
