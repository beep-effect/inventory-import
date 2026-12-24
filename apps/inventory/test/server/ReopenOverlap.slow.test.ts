/**
 * Two tabs and a reopen interrupted after DraftRows committed. Hold a GET after its first draft read.
 * The second tab records the reopen through the member API and never runs the old follow-up D1 write.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual, identity } from "effect/Function"
import * as Latch from "effect/Latch"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import * as TestClock from "effect/testing/TestClock"

import type { AtLeastInput } from "@alchemy.run/domain/Query"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DraftBusy } from "@inventory/catalog-contract/Import/Import.rejection"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { aroundWrites, as, heldStores, testAppAround, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { marcus } from "./support/members.ts"
import { itemsWritten, recorded } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { recordingTracer } from "./support/spans.ts"
import { upload } from "./support/upload.ts"

const memberId = marcus.id
const acting = as(memberId)
const headers = R.singleton(actingAsHeader, memberId)

const confirmed = Effect.fn("test.confirmed")(function* (
  client: TestClient
): Effect.fn.Return<
  ImportView,
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<typeof savedBy>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>,
  Models
> {
  const table = yield* stage(new File([clean], "reopen.csv"))
  const staged = yield* upload({ client, table }).pipe(acting)
  const params = { id: staged.id }
  yield* savedBy({ who: marcus, id: staged.id, set: { "row-2": RowDecision.fromFlags({ out: true }) } })
  const ready = yield* client.imports.get({ params, query: { row: [] } }).pipe(acting)
  const payload = ConfirmRequest.make({ ...pressed(ready), revision: ready.revision, madeOn: {}, set: {}, clear: [] })
  const closed = yield* client.imports.commit({ params, payload }).pipe(acting)
  yield* itemsWritten({ importId: staged.id, memberId })
  expect(closed.status).toBe("Imported")
  expect(R.keys(closed.decisions)).toEqual(["row-2"])
  return closed
})

const expectOneReopen = Effect.fn("test.expectOneReopen")(function* ({
  closed,
  opened
}: {
  readonly closed: ImportView
  readonly opened: ImportView
}): Effect.fn.Return<void, never, Models | Scope.Scope> {
  expect(opened.id).toBe(closed.id)
  expect(opened.status).toBe("Open")
  expect(opened.revision).toBe(closed.revision + 1)
  expect(pressOf(opened.press).seen).toBe(pressOf(closed.press).seen + 1)
  expect(opened.decisions).toEqual(closed.decisions)
  const history = yield* recorded({ importId: closed.id, memberId })
  expect(A.filter(history, (entry) => entry.tag === "ImportReopened")).toHaveLength(1)
})

const armed = Deferred.makeUnsafe<void>()
const captured = Deferred.makeUnsafe<void>()
const resume = Deferred.makeUnsafe<void>()
const holdFirstRead = aroundWrites({
  commit: identity,
  takeBack: identity,
  find: (next) =>
    dual(
      2,
      Effect.fn("Imports.find")(function* (
        id: string,
        org: OrganizationId
      ): Effect.fn.Return<O.Option<Draft>, StorageUnavailable> {
        const found = yield* next(id, org)
        if (yield* Deferred.isDone(armed)) {
          const first = yield* Deferred.succeed(captured, undefined)
          if (first) yield* Deferred.await(resume)
        }
        return found
      })
    )
})

layer(testAppAround(holdFirstRead), { timeout: "60 seconds" })("a reopen in another tab", (it) => {
  it.effect(
    "publishes one open revision even if the caller stops after projection and a read already holds the closed draft",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof confirmed>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["reopen"]>>
      | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const closed = yield* confirmed(client)
      const importId = closed.id
      const params = { id: importId }
      const seen = pressOf(closed.press).seen
      yield* Deferred.succeed(armed, undefined)
      const read = client.imports.get({ params, query: { row: [] } }).pipe(acting)
      const pending = yield* read.pipe(Effect.forkScoped)
      yield* Deferred.await(captured)
      // Stop at the same projection barrier as ImportCommands.reopen. No HTTP follow-up can repair the row.
      const member = yield* (yield* Models).catalogMember
      const receipt = yield* member
        .ReopenImport({ importId, seen }, { headers, commandId: "cut-off-reopen" })
        .pipe(Effect.orDie)
      yield* member.ImportReview({ importId }, { headers, atLeast: receipt.commits }).pipe(Effect.orDie)
      const fresh = yield* read.pipe(Effect.ensuring(Deferred.succeed(resume, undefined)))
      const overlapping = yield* Fiber.join(pending)
      yield* expectOneReopen({ closed, opened: fresh })
      expect(overlapping).toEqual(fresh)
      const repeated = yield* client.imports.reopen({ params }).pipe(acting)
      expect(repeated).toEqual(fresh)
      const trail = yield* client.activity.recent().pipe(acting)
      expect(A.filter(trail, (line) => line.action === "ReopenedAnImport")).toHaveLength(1)
    })
  )
})

// See the retry read the projected place, even though the app and the model use separate D1 adapters.
const heldReopen = () => {
  const host = heldStores()
  const waiting = Latch.makeUnsafe()
  const reading = Latch.makeUnsafe()
  const recording = recordingTracer({
    onStart: (name) => {
      if (name === "Confirm.waitForDraftRows") waiting.openUnsafe()
      if (waiting.isOpen() && name === "DraftStore.read") reading.openUnsafe()
    }
  })
  return {
    app: testAppOn(host.models).pipe(Layer.provideMerge(recording.layer)),
    hold: host.draftRows.close.pipe(Effect.andThen(waiting.close), Effect.andThen(reading.close)),
    release: host.draftRows.open,
    reading: reading.await
  }
}

// Observe the first command independently of its HTTP answer. The projection is still held.
const recordedReopen = Effect.fn("test.recordedReopen")(function* (
  closed: ImportView
): Effect.fn.Return<AtLeastInput, never, Models | Scope.Scope> {
  const member = yield* (yield* Models).catalogMember
  const change = pressOf(closed.press).seen + 1
  const snapshot = yield* member.ImportStatus.watch(closed.id, { headers }).pipe(
    Stream.filter(({ state }) => P.isNotNull(state) && ImportState.guards.Open(state) && state.changes === change),
    Stream.runHead,
    Effect.flatMap(Effect.fromOption),
    Effect.orDie
  )
  const position = yield* Effect.fromOption(O.fromNullOr(snapshot.position)).pipe(Effect.orDie)
  return { stream: position.stream, version: position.seq }
})

// The retry polls DraftRows on the handler's test clock. Give the projection a database turn between polls.
const delivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(SqlClient.SqlClient, (sql) =>
    Effect.raceFirst(
      effect,
      TestClock.adjust("25 millis").pipe(Effect.andThen(sql`SELECT 1`.pipe(Effect.orDie)), Effect.forever)
    )
  )

const overlap = heldReopen()
layer(overlap.app, { timeout: "60 seconds" })("two reopens while DraftRows is behind", (it) => {
  it.effect(
    "both callers receive the same open revision and keep the saved choice",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof confirmed>> | Effect.Error<ReturnType<TestClient["imports"]["reopen"]>>,
      TestApiNeeds<"imports"> | Models | Scope.Scope | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const closed = yield* confirmed(client)
      const importId = closed.id
      const params = { id: importId }
      const reopen = client.imports.reopen({ params }).pipe(acting)
      yield* overlap.hold
      const first = yield* reopen.pipe(Effect.forkScoped)
      yield* recordedReopen(closed)
      const second = yield* reopen.pipe(Effect.forkScoped)
      yield* Effect.raceFirst(overlap.reading, Fiber.await(second))
      expect(second.pollUnsafe()).toBeUndefined()
      const during = yield* client.imports
        .get({ params, query: { row: [] } })
        .pipe(acting, Effect.ensuring(overlap.release))
      expect(during.revision).toBe(closed.revision)
      expect(during.status).toBe("Imported")
      expect(pressOf(during.press).seen).toBe(pressOf(closed.press).seen)
      // The first press waits for projection on the real clock. Keep the retry's deadline frozen until then.
      const opened = yield* Fiber.join(first)
      const again = yield* second.pipe(Fiber.join, delivering)
      expect(again).toEqual(opened)
      yield* expectOneReopen({ closed, opened })
    })
  )
})

const late = heldReopen()
layer(late.app, { timeout: "60 seconds" })("a reopen that stays behind", (it) => {
  it.effect(
    "times out with the existing draft refusal without opening the old revision",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof confirmed>>,
      TestApiNeeds<"imports"> | Models | Scope.Scope | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const closed = yield* confirmed(client)
      const importId = closed.id
      const params = { id: importId }
      const member = yield* (yield* Models).catalogMember
      const read = client.imports.get({ params, query: { row: [] } }).pipe(acting)
      const before = yield* read
      yield* late.hold
      const reopen = client.imports.reopen({ params }).pipe(acting, Effect.result)
      const first = yield* reopen.pipe(Effect.forkScoped)
      const atLeast = yield* recordedReopen(closed)
      const retry = yield* reopen.pipe(Effect.forkScoped)
      yield* Effect.raceFirst(late.reading, Fiber.await(retry))
      const [initial, repeated] = yield* Effect.all([Fiber.join(first), Fiber.join(retry)], {
        concurrency: 1
      }).pipe(delivering)
      const refused = DraftBusy.make({ detail: ReviewFailure.cases.BusyDraft.make({}) })
      assertFailure(initial, refused)
      assertFailure(repeated, refused)
      const after = yield* read.pipe(Effect.ensuring(late.release))
      expect(after).toEqual(before)
      yield* member.ImportReview({ importId }, { headers, atLeast }).pipe(Effect.orDie)
      const opened = yield* read
      yield* expectOneReopen({ closed, opened })
    })
  )
})
