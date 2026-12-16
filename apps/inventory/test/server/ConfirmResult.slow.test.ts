/**
 * The Result step's numbers read through `ImportResultCounts` with a confirm's receipts, on D1, with the counts
 * `ImportBatches` writes once the confirm's items are written held behind a gate the test opens (`heldStores`). The
 * messy sample confirmed through the app stores 155 items; asked with the confirm's receipt, the query answers who
 * and when and no count while the items' counts are not written; asked with the receipt of `ItemsWritten`, it waits
 * for them, then answers counts that add up to the file's 200 rows. And a confirm whose counts' write fails stays
 * confirmed: the write is tried again and lands (decision 19). The one thing not to break: nothing is counted before
 * the projection has stored it.
 *
 * Said plainly: tests on D1, not a proof. The same 155 and 200 read by polling, and compared row by row with today's
 * tables, are `ImportBatchesHosted.slow.test.ts`'s; a write handed twice, `ImportBatchStore.slow.test.ts`'s.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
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
import type { ItemChanged, ItemNotFound } from "@inventory/catalog-contract/Catalog.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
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
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, heldStores, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsTakenBack, itemsWritten, statusOf } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { storedItems } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

const host = heldStores()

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
  | RevisionAhead
  | DecisionsInConfirm
  | DraftMoved
  | AcceptsTakenBack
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
      TestApiNeeds<"imports" | "items"> | Models | SqlClient.SqlClient | Scope.Scope | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(marcus))
      yield* host.batchesWritten.close
      yield* Effect.gen(function* () {
        yield* delivering(
          client.imports
            .commit({
              params: { id: staged.id },
              payload: ConfirmRequest.make({
                ...pressed(staged),
                revision: staged.revision,
                madeOn: {},
                set: {},
                clear: []
              })
            })
            .pipe(marcus)
        )
        yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
        const stored = yield* storedItems("org_prairie")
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
      ConfirmErrors | SqlError.SqlError | ItemChanged | ItemNotFound,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const staged = yield* delivering(upload({ client, table }).pipe(marcus))
      yield* host.failWritten(1)
      yield* delivering(
        client.imports
          .commit({
            params: { id: staged.id },
            payload: ConfirmRequest.make({
              ...pressed(staged),
              revision: staged.revision,
              madeOn: {},
              set: {},
              clear: []
            })
          })
          .pipe(marcus)
      )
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

      // On the memory host the key's run is tried again when the import's next event comes: here, its take-back.
      const view = yield* delivering(client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus))
      yield* delivering(client.imports.takeBack({ params: { id: staged.id }, payload: takeBackOf(view) }).pipe(marcus))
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
})
