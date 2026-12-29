/**
 * The Result step's numbers read through `ImportResultCounts` with a confirm's receipts, on D1, with the counts
 * `ImportBatches` writes once the confirm's items are written held behind a gate the test opens (`heldStores`). The
 * messy sample confirmed through the app stores 155 items; asked with the confirm's receipt, the query answers who
 * and when and no count while the items' counts are not written; asked with the receipt of `ItemsWritten`, it waits
 * for them, then answers counts that add up to the file's 200 rows. And a confirm whose counts' write fails stays
 * confirmed: the write is tried again and lands (decision 19). The one thing not to break: nothing is counted before
 * the projection has stored it.
 *
 * And a piece of the item writer that fails after its commands reached some items is run again under the same command
 * ids: every item is written once, and none is counted as already there. The same when the run itself is started again
 * from its first line, which sends nothing for the pieces that were finished.
 *
 * Said plainly: tests on D1, not a proof. The same 155 and 200 read by polling, and from the tables themselves,
 * are `ImportBatchesHosted.slow.test.ts`'s; a write handed twice, `ImportBatchStore.slow.test.ts`'s.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import * as Aggregate from "@alchemy.run/domain/Aggregate"
import type { AtLeastInput } from "@alchemy.run/domain/Query"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AlreadyImported,
  DraftMoved,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftBusy } from "@inventory/catalog-contract/Import/Import.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { as, heldStores, losingAnItemsAnswer, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsTakenBack, itemsWritten, statusOf } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { itemsAs } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

const host = heldStores()
// The clean sample's 25 rows are one piece, sent 16 at a time: the tenth send is lost with others beside it.
const lossy = losingAnItemsAnswer({ nth: 10, times: 1 })
// The messy sample's 155 items are three pieces of 64, 64 and 27: the lost command is of the second. The step's first
// two waits are held in memory. Its third is longer than the engine holds a run for, so the run is started again.
const replayed = losingAnItemsAnswer({ nth: 70, times: 3 })

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ importId: S.String }).annotate({ description: "The import a read names" })
) {}

/** A confirm's counts as `importBatchRow` holds them once its items are written. */
class Counted extends S.Opaque<Counted, { readonly brand: unique symbol }>()(
  S.Struct({ created: S.Int, notImported: S.Int }).annotate({
    description: "A confirm's created and not-imported counts as ImportBatches stored them"
  })
) {}
const headers = R.singleton(actingAsHeader, "mem_marcus")

/** A read of the database, which lets the server's polls and the host's deliveries run between a test's steps. */
const tick = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`SELECT 1`.pipe(Effect.orDie)
})

/** Runs `effect` while the clock moves on by 25 ms at a time, with a read of the database between. */
const delivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.forever))

/** Whether an event a read answers is the import's event of each kind. */
const isA = {
  ImportConfirmed: ImportConfirmed.Event.is,
  ItemsWritten: ItemsWritten.Event.is,
  ItemsTakenBack: ItemsTakenBack.Event.is
}

/**
 * The receipt of the import's event tagged `tag`: its place in the import's own stream. `ImportStatus` emits every
 * event of the import as it is, so its place in the view is its place in the stream; the view's own envelope names
 * the view, which a read `atLeast` would not wait on.
 */
const receiptOf = Effect.fn("test.receiptOf")(function* ({
  importId,
  is
}: {
  readonly importId: ImportId
  readonly is: (event: unknown) => boolean
}): Effect.fn.Return<AtLeastInput, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const history = yield* member.ImportStatus.list(importId, { headers }).pipe(Effect.orDie)
  const found = A.findFirst(history.entries, (entry) => is(entry.event))
  assertTrue(O.isSome(found), "expected the import to have recorded the event asked for")
  return { stream: Aggregate.streamOf(Import.ref(importId)), version: found.value.envelope.seq }
})

/** `ImportResultCounts` as the member reads it once `ImportBatches` has handled what `receipt` recorded. */
const countsAfter = Effect.fn("test.countsAfter")(function* ({
  importId,
  receipt
}: {
  readonly importId: ImportId
  readonly receipt: AtLeastInput
}): Effect.fn.Return<ResultCounts, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  return yield* member.ImportResultCounts({ importId }, { headers, atLeast: receipt }).pipe(Effect.orDie)
})

/** Marcus presses Confirm on the import as it was staged, with no decision of its own. */
const confirm = Effect.fn("test.confirm")(function* ({
  client,
  staged
}: {
  readonly client: TestClient
  readonly staged: ImportView
}): Effect.fn.Return<
  void,
  Effect.Error<ReturnType<TestClient["imports"]["commit"]>>,
  SqlClient.SqlClient | Effect.Services<ReturnType<TestClient["imports"]["commit"]>>
> {
  const payload = ConfirmRequest.make(pressed(staged))
  yield* client.imports.commit({ params: { id: staged.id }, payload }).pipe(as("mem_marcus"), delivering)
})

/** Each item of the import is stored once, and counted as created: none is reported as already there. */
const writtenOnce = Effect.fn("test.writtenOnce")(function* ({
  importId,
  items,
  rows
}: {
  readonly importId: ImportId
  readonly items: number
  readonly rows: number
}): Effect.fn.Return<void, never, Models | SqlClient.SqlClient | Scope.Scope> {
  const stored = yield* itemsAs("mem_marcus")
  expect(A.dedupe(A.map(stored, (item) => item.sku))).toHaveLength(items)
  expect(stored).toHaveLength(items)
  const written = yield* receiptOf({ importId, is: isA.ItemsWritten })
  const counts = yield* delivering(countsAfter({ importId, receipt: written }))
  assertTrue(ResultCounts.guards.Written(counts), `expected the counts, read ${counts.kind}`)
  expect([counts.created, counts.already, counts.notImported, counts.rows]).toEqual([items, 0, rows - items, rows])
})

type ConfirmErrors =
  | S.SchemaError
  | FileProblem
  | Forbidden
  | NotSignedIn
  | StorageUnavailable
  | UploadNotFound
  | ImportNotFound
  | AlreadyImported
  | DraftBusy
  | DraftMoved
  | BadRequestProblem
  | RequestRejected
  | InternalServerErrorProblem
  | CrossSiteRequest
  | HttpClientError

layer(testAppOn(host.models))("the Result's numbers read with the confirm's receipt, on D1", (it) => {
  it.effect(
    "the messy sample confirmed stores 155 items; no count until they are written, then counts adding up to 200",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ConfirmErrors | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(marcus))
      yield* host.batchesWritten.close
      yield* Effect.gen(function* () {
        yield* confirm({ client, staged })
        yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
        const stored = yield* itemsAs("mem_marcus")
        expect(stored.length).toBe(155)

        // With the confirm's receipt: who and when, and no count, while the items' counts are not written.
        const confirmed = yield* receiptOf({ importId: staged.id, is: isA.ImportConfirmed })
        const atConfirm = yield* countsAfter({ importId: staged.id, receipt: confirmed })
        expect(atConfirm.kind).toBe("Writing")

        // With the receipt of the items written: it waits for their counts, and answers nothing while the gate is shut.
        const written = yield* receiptOf({ importId: staged.id, is: isA.ItemsWritten })
        const asked = yield* Effect.forkChild(countsAfter({ importId: staged.id, receipt: written }))
        yield* TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.repeat({ times: 40 }))
        const meanwhile = yield* Effect.sync(() => asked.pollUnsafe())
        expect(meanwhile).toBeUndefined()
        yield* host.batchesWritten.open
        const counts = yield* asked.pipe(Fiber.join, delivering)
        assertTrue(ResultCounts.guards.Written(counts), `expected the counts, read ${counts.kind}`)
        expect([counts.created, counts.updated, counts.already, counts.notImported, counts.takenBack]).toEqual([
          155, 0, 0, 45, 0
        ])
        expect([
          counts.created + counts.updated + counts.already + counts.notImported + counts.takenBack,
          counts.rows
        ]).toEqual([200, 200])
      }).pipe(Effect.ensuring(host.batchesWritten.open))
    })
  )

  it.effect(
    "a confirm whose counts' write fails stays confirmed, is written with the import's next event, and its take-back counted as the walk did",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ConfirmErrors | SqlError.SqlError,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(marcus))
      yield* host.failWritten(1)
      yield* confirm({ client, staged })
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const counted = (importId: string) =>
        SqlSchema.findAll({
          Request: Asked,
          Result: Counted,
          execute: (asked) => sql`SELECT created, notImported FROM importBatchRow
            WHERE importId = ${asked.importId} AND created IS NOT NULL`
        })(Asked.make({ importId }))

      // The write of its counts died: the import stays confirmed, and the Result says nothing is counted yet.
      const written = yield* receiptOf({ importId: staged.id, is: isA.ItemsWritten })
      const models = yield* Models
      const member = yield* models.catalogMember
      const timedOut = yield* delivering(
        member
          .ImportResultCounts({ importId: staged.id }, { headers, atLeast: written })
          .pipe(Effect.match({ onFailure: (refused) => refused._tag, onSuccess: (counts) => counts.kind }))
      )
      expect(timedOut).toBe("ConsistencyTimeout")
      const status = yield* statusOf({ importId: staged.id, memberId: "mem_marcus" })
      expect(O.exists(status, ImportState.guards.Imported)).toBe(true)
      const before = yield* counted(staged.id)
      expect(before).toEqual([])

      // Until the counts are stored, a take-back pressed in the app is told the import is still being written.
      const view = yield* delivering(client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus))
      const payload = takeBackOf(view)
      const busy = yield* delivering(
        client.imports
          .takeBack({ params: { id: staged.id }, payload })
          .pipe(marcus, Effect.match({ onFailure: DraftBusy.is, onSuccess: () => false }))
      )
      expect(busy).toBe(true)

      // A deployed host tries the write again by itself after some seconds. The memory host tries it when the import's
      // next event comes, so the test sends the model one: the take-back.
      const server = yield* models.catalogServer
      yield* delivering(
        server
          .TakeBackImport(
            TakeBackImport.Command.make({ importId: staged.id, seen: payload.seen, kept: 0, keptReplaced: 0 }),
            { commandId: payload.commandId, headers }
          )
          .pipe(Effect.orDie)
      )
      yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
      const after = yield* counted(staged.id)
      expect(after).toEqual([Counted.make({ created: 25, notImported: 0 })])

      // Read with the receipt of the take-back's walk, the Result says what the walk did: every row taken back.
      const walked = yield* receiptOf({ importId: staged.id, is: isA.ItemsTakenBack })
      const counts = yield* delivering(countsAfter({ importId: staged.id, receipt: walked }))
      assertTrue(ResultCounts.guards.Written(counts), `expected the counts, read ${counts.kind}`)
      expect([
        counts.created,
        counts.updated,
        counts.already,
        counts.notImported,
        counts.takenBack,
        counts.rows
      ]).toEqual([0, 0, 0, 0, 25, 25])
    })
  )

  it.effect(
    "a press whose plan the nightly sweep keeps before its items are written reads as recorded, of an import that is not open",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ConfirmErrors | SqlError.SqlError,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(marcus))
      const payload = ConfirmRequest.make(pressed(staged))
      const { commandId } = payload
      const told = Effect.gen(function* () {
        const standing = yield* client.imports.press({ params: { id: staged.id, commandId } })
        const view = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } })
        return [standing, view.status]
      }).pipe(marcus, delivering)
      yield* host.itemWriter.close
      yield* client.imports.commit({ params: { id: staged.id }, payload }).pipe(marcus, delivering)
      yield* statusOf({ importId: staged.id, memberId: "mem_marcus" }).pipe(
        Effect.repeat({ until: O.exists(ImportState.itemsBeingWritten), times: 2000 }),
        delivering
      )
      // What the sweep records of a plan a day old whose import the model holds as confirmed.
      yield* sql`UPDATE confirmPlan SET kept = 1 WHERE commandId = ${commandId}`
      const kept = yield* told
      expect(kept).toEqual(["Recorded", "Imported"])

      yield* host.itemWriter.open
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const written = yield* told
      expect(written).toEqual(["Recorded", "Imported"])
    }, Effect.ensuring(host.itemWriter.open))
  )
})

layer(testAppOn(lossy.models))("a piece of the item writer that is run again, on D1", (it) => {
  it.effect(
    "a piece that failed with an item's answer lost sends the same commands again and writes every item once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ConfirmErrors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(as("mem_marcus")))
      yield* confirm({ client, staged })
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })

      // The command whose answer was lost went out twice under one id, and no row was given a second one.
      const resent = yield* lossy.resent
      const sent = yield* lossy.sent
      expect(resent).toHaveLength(2)
      expect(A.dedupe(sent)).toHaveLength(25)
      yield* writtenOnce({ importId: staged.id, items: 25, rows: 25 })
    })
  )
})

layer(testAppOn(replayed.models))("a run of the item writer that is started again, on D1", (it) => {
  it.effect(
    "a run replayed past a piece that failed three times sends no finished piece again and writes every item once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ConfirmErrors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(as("mem_marcus")))
      yield* confirm({ client, staged })
      // The lost command's sends once it went out `times` times, or after 2000 steps of the clock.
      const sentTimes = ({ times, step }: { readonly times: number; readonly step: Duration.Input }) =>
        TestClock.adjust(step).pipe(
          Effect.andThen(tick),
          Effect.andThen(replayed.resent),
          Effect.repeat({ until: (sent) => sent.length >= times, times: 2000 }),
          Effect.map((sent) => sent.length)
        )
      const first = yield* sentTimes({ times: 1, step: "25 millis" })
      const third = yield* sentTimes({ times: 3, step: "1 second" })
      const readsBefore = yield* replayed.planReads
      const fourth = yield* sentTimes({ times: 4, step: "1 second" })
      const readsAfter = yield* replayed.planReads
      expect([first, third, fourth]).toEqual([1, 3, 4])
      // The run was started again before the fourth try: it read the confirm's plan once more.
      expect(readsAfter - readsBefore).toBe(1)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })

      // The lost command went out four times under one id. The first piece was finished before it: the replay sent
      // none of its commands again, and no row was given a second id.
      const resent = yield* replayed.resent
      const sent = yield* replayed.sent
      expect(resent).toHaveLength(4)
      const finished = A.take(sent, 64)
      expect(A.intersection(finished, A.drop(sent, 64))).toEqual([])
      expect(A.dedupe(sent)).toHaveLength(155)
      yield* writtenOnce({ importId: staged.id, items: 155, rows: 200 })
    })
  )
})
