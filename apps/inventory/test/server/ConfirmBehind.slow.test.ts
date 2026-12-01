/**
 * Confirm pressed while the import's rows are one act behind its record, on D1, with the catalog's model on the memory
 * host (`heldStores`: `DraftRows`' writes behind a gate the test shuts and opens): `DraftRows` has
 * written the person's act on row 2 and not yet the undo of it. The confirm's handler waits until the rows are written
 * up to the import's last change, then builds its plan there and sends `ConfirmImport` (decision 18). The model
 * refuses a plan built at an earlier change, `PlanBehind`. The one thing not to break: no plan is built from rows that
 * are behind the record, so nothing is confirmed that the person did not see.
 *
 * Said plainly: tests, not a proof. The handler waits on what `DraftRows` stored (`waitForDraftRows`, the place it
 * last wrote against the import's last change), not on `DraftRows.caughtUp`. A press that waits ten seconds and is
 * refused as still saving is `ConfirmRevision.slow.test.ts`'s; the refusal in the model's own words is the story of
 * `PlanBehind` in `Review.story.test.ts`.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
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

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { PlanBehind } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, heldStores, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { recorded } from "./support/model.ts"
import { upload } from "./support/upload.ts"

const host = heldStores()
const headers = { [actingAsHeader]: "mem_marcus" }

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

/**
 * Runs `effect` while the clock moves on by the handler's poll (25 ms) at a time, with a read of the database between,
 * so the server's polls and the host's deliveries land between the steps.
 */
const delivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.raceFirst(effect, Effect.forever(Effect.andThen(TestClock.adjust("25 millis"), tick)))

/** Row 2 left out, sent to the model as the screen sends an act. Its change, as the model answers it. */
const leaveOutRowTwo = Effect.fn("test.leaveOutRowTwo")(function* (
  importId: ImportId
): Effect.fn.Return<number, S.SchemaError, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const flags = yield* S.encodeEffect(FlagsText)(decisionFromFlags({ out: true }))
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
        label: "Leave out row 2"
      },
      { headers }
    )
    .pipe(Effect.orDie)
  yield* member.ImportReview({ importId }, { atLeast: decided.commits, headers }).pipe(Effect.orDie)
  return decided.reply.change
})

type PressErrors =
  | S.SchemaError
  | SqlError.SqlError
  | FileProblem
  | Forbidden
  | NotSignedIn
  | UploadNotFound
  | ImportNotFound
  | AlreadyImported
  | DraftBusy
  | RevisionAhead
  | DraftMoved
  | AcceptsTakenBack
  | BadRequestProblem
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
      const opened: ImportView = yield* delivering(client.imports.get({ params: { id: staged.id } }).pipe(marcus))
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
            payload: ConfirmRequest.make(
              {
                commandId: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
                seen: undone.reply.change,
                shown,
                revision: opened.revision,
                madeOn: {},
                set: {},
                clear: []
              },
              { disableChecks: true }
            )
          })
          .pipe(marcus)
      )
      // A second of the handler's polls, nothing delivered: no plan is staged and nothing is confirmed.
      yield* Effect.repeat(Effect.andThen(TestClock.adjust("25 millis"), tick), { times: 40 })
      const waiting = yield* writtenOf(staged.id)
      expect(waiting).toEqual([Written.make({ change: 1, plans: 0, planAt: null })])

      // Delivered: the rows catch up, and the plan is built at the import's last change and confirmed.
      yield* host.draftRows.open
      const confirmed = yield* press.pipe(Fiber.join, delivering)
      expect(confirmed.status).toBe("imported")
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
      const opened = yield* delivering(client.imports.get({ params: { id: staged.id } }).pipe(marcus))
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
      expect(S.is(PlanBehind)(refused) ? [refused._tag, refused.last] : refused).toEqual(["PlanBehind", decided])
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.map(events, (event) => event.tag)).toEqual(["ImportStaged", "ActCounted"])
    })
  )
})
