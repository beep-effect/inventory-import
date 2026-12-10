/**
 * Activity reads the catalog model's confirm lines beside today's trail, on the real handlers, the catalog's model and
 * a fresh D1: a confirm the model took is said once, by the model's line, and today's confirm writes none; an import
 * the model has no record of keeps today's line; a take-back keeps today's line until `EditItem`, with the model's
 * hidden; a press whose D1 write was refused shows its failure line and no model line; and a page of both keeps the
 * newest 500 in order. The one thing not to break: every confirm and take-back is said once, and only once D1 holds it.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { itemsOfRow, needsAtStart } from "@inventory/catalog-domain/Review/Review.rules"
import type { Activity } from "@inventory/kernel/Activity"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { marcus as marcusMember } from "./support/members.ts"
import { itemsTakenBack, itemsWritten, statusOf } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { trailHolding } from "./support/trail.ts"
import { beginUpload, sendChunk, upload } from "./support/upload.ts"

/** What a test here may fail with: the client's calls, the staging of the file and the SQL it reads. */
type Failure =
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<typeof beginUpload>>
  | Effect.Error<ReturnType<typeof sendChunk>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>
  | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
  | ImportView
  | Cause.NoSuchElementError
  | StorageUnavailable
  | SqlError.SqlError
  | S.SchemaError

/** A line of the confirm of `fileName`, as Activity words it. */
const importedFrom = (fileName: string) => (line: Activity) =>
  line.action === "ImportedItems" && Str.includes(fileName)(line.detail)

/** A take-back's line, as Activity words it. */
const tookBack = (line: Activity) => line.action === "TookBackAnImport"

/** A new press of Confirm on what `view` shows, at its revision. */
const confirmOf = (view: ImportView) =>
  ConfirmRequest.make({ ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] })

/** How many lines of `action` the organization's `activity` table holds that name `fileName`. */
const ownLines = Effect.fn("test.ownLines")(function* (input: {
  readonly actions: A.NonEmptyReadonlyArray<string>
  readonly fileName: string
}): Effect.fn.Return<number, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const counted = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: S.Struct({ n: S.Int }),
    execute: () => sql`SELECT count(*) AS n FROM activity WHERE organizationId = 'org_prairie'
      AND action IN ${sql.in(input.actions)} AND (detail LIKE ${`%${input.fileName}%`}
        OR json_extract(fact, '$.fileName') = ${input.fileName})`
  })(undefined)
  return A.reduce(counted, 0, (sum, row) => sum + row.n)
})

layer(TypedApp)("a confirm the catalog's model took", (it) => {
  it.effect(
    "is said once, by the model's line naming its press, and today's confirm writes no line of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "model_once.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const payload = confirmOf(staged)
      const confirmed = yield* client.imports.commit({ params: { id: staged.id }, payload }).pipe(marcus)
      expect(confirmed.status).toBe("Imported")
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, importedFrom("model_once.csv"))
      })
      expect(A.filter(trail, importedFrom("model_once.csv")).length).toBe(1)
      // The line is the model's, under the press that landed; `activity` holds none for this confirm.
      const kept = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ pressId: S.String }),
        execute: () => sql`SELECT pressId FROM importLineRow WHERE organizationId = 'org_prairie'
          AND json_extract(fact, '$.fileName') = 'model_once.csv'`
      })(undefined)
      expect(kept).toEqual([{ pressId: payload.commandId }])
      const own = yield* ownLines({ actions: ["Imported", "ImportedItems"], fileName: "model_once.csv" })
      expect(own).toBe(0)
    })
  )
})

layer(TypedApp)("an import the catalog's model has no record of", (it) => {
  it.effect(
    "keeps today's confirm line, said once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | ImportStore | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "fallback.csv"))
      // Sent as the browser sends it, then finished in D1 alone: no `ImportStaged` in the model.
      const begun = yield* beginUpload({ client, table, key: O.none() }).pipe(marcus)
      yield* Effect.forEach(begun.chunks, (_, seq) => sendChunk({ client, id: begun.id, chunks: begun.chunks, seq }), {
        concurrency: 1,
        discard: true
      }).pipe(marcus)
      const store = yield* ImportStore
      // The upload's pieces are stored in D1.
      const found = yield* store.findUpload(begun.id, marcusMember)
      const pending = yield* Effect.fromOption(found)
      yield* store.finishUpload(pending, marcusMember, needsAtStart({ table, itemsOf: itemsOfRow }))
      const unrecorded = yield* statusOf({ importId: begun.id, memberId: "mem_marcus" })
      assertNone(unrecorded)

      const staged = yield* client.imports.get({ query: { row: [] }, params: { id: begun.id } }).pipe(marcus)
      const confirmed = yield* client.imports
        .commit({ params: { id: staged.id }, payload: confirmOf(staged) })
        .pipe(marcus)
      expect(confirmed.status).toBe("Imported")
      const trail = yield* client.activity.recent().pipe(marcus)
      expect(A.filter(trail, importedFrom("fallback.csv")).length).toBe(1)
      const own = yield* ownLines({ actions: ["Imported", "ImportedItems"], fileName: "fallback.csv" })
      expect(own).toBe(1)
    })
  )
})

layer(TypedApp)("a confirm, then a take-back, both taken by the model", (it) => {
  it.effect(
    "shows two lines: the model's confirm line and today's take-back line, the model's take-back line kept hidden",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "both.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const confirmed = yield* client.imports
        .commit({ params: { id: staged.id }, payload: confirmOf(staged) })
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, importedFrom("both.csv"))
      })
      const back = yield* client.imports
        .takeBack({ params: { id: staged.id }, payload: takeBackOf(confirmed) })
        .pipe(marcus)
      expect(back.status).toBe("TakenBack")
      yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
      // The model keeps its take-back line too, once the walk is recorded: wait for it, so the trail below is read
      // with both tables holding a line for the take-back.
      const modelTakeBacks = SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ n: S.Int }),
        execute: () => sql`SELECT count(*) AS n FROM importLineRow WHERE organizationId = 'org_prairie'
          AND action IN ('TookBack', 'TookBackAnImport')`
      })(undefined)
      const held = yield* Effect.andThen(TestClock.adjust("25 millis"), modelTakeBacks).pipe(
        Effect.repeat({ until: (rows) => A.some(rows, (row) => row.n === 1), times: 2000 })
      )
      expect(held).toEqual([{ n: 1 }])
      const trail = yield* client.activity.recent().pipe(marcus)
      expect([A.filter(trail, importedFrom("both.csv")).length, A.filter(trail, tookBack).length]).toEqual([1, 1])
      const own = yield* ownLines({ actions: ["TookBack", "TookBackAnImport"], fileName: "both.csv" })
      expect(own).toBe(1)
    })
  )
})

layer(TypedApp)("a confirm the model took whose D1 write is refused", (it) => {
  it.effect(
    "shows its failure line and no model line; the next press shows one",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "refused.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      // D1 refuses the batch's insert of the items: nothing of the confirm is stored.
      yield* sql`CREATE TRIGGER confirm_refused BEFORE INSERT ON item
        BEGIN SELECT RAISE(ABORT, 'the test refuses the insert'); END`
      const refusedPress = confirmOf(staged)
      const refused = yield* client.imports
        .commit({ params: { id: staged.id }, payload: refusedPress })
        .pipe(marcus, Effect.flip)
      expect(StorageUnavailable.is(refused)).toBe(true)
      yield* sql`DROP TRIGGER confirm_refused`
      // A line naming the refused press, as the model writes one for a press it took.
      yield* sql`INSERT INTO importLineRow (organizationId, id, actorId, actorName, action, detail, createdAt, fact,
        pressId) VALUES ('org_prairie', '00000000-0000-4000-9000-000000000001', 'mem_marcus', 'Marcus Oyelaran',
        'ImportedItems', 'refused.csv: the refused press', '2030-01-01T00:00:00.000Z', NULL, ${refusedPress.commandId})`
      const afterRefusal = yield* client.activity.recent().pipe(marcus)
      expect(
        A.map(
          A.filter(afterRefusal, (line) => line.action === "ImportFailed"),
          (line) => line.detail
        )
      ).toEqual(["refused.csv"])
      expect(A.filter(afterRefusal, importedFrom("refused.csv"))).toEqual([])

      // Pressed again on the import as it is now, it is written and said once. The model still holds the refused
      // press's confirm and lets this one through without recording it, so its line is today's, written with it.
      const still = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      const confirmed = yield* client.imports
        .commit({ params: { id: staged.id }, payload: confirmOf(still) })
        .pipe(marcus)
      expect(confirmed.status).toBe("Imported")
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, importedFrom("refused.csv"))
      })
      const said = A.filter(trail, importedFrom("refused.csv"))
      expect([said.length, A.some(said, (line) => Str.includes("the refused press")(line.detail))]).toEqual([1, false])
      const own = yield* ownLines({ actions: ["Imported", "ImportedItems"], fileName: "refused.csv" })
      expect(own).toBe(1)
    })
  )
})

layer(TypedApp)("a page of Activity over both tables", (it) => {
  it.effect(
    "keeps the newest 500 lines of the two, newest first, interleaved by when each was stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      // One confirm the model took, so a press `importBatch` holds is there for the model's lines to name.
      const table = yield* stage(new File([clean], "paged.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const payload = confirmOf(staged)
      yield* client.imports.commit({ params: { id: staged.id }, payload }).pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      // 300 lines of the trail at the even seconds, 300 of the model at the odd ones, newer than anything before.
      yield* sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
        SELECT printf('00000000-0000-4000-8000-%012d', i), 'org_prairie', 'mem_marcus', 'Marcus Oyelaran',
          'UploadedAFile', 'own ' || i, strftime('%Y-%m-%dT%H:%M:%fZ', '2030-01-01', '+' || (2 * i) || ' seconds')
        FROM n`
      yield* sql`INSERT INTO importLineRow (organizationId, id, actorId, actorName, action, detail, createdAt, fact,
          pressId)
        WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
        SELECT 'org_prairie', printf('00000000-0000-4000-9000-%012d', i), 'mem_marcus', 'Marcus Oyelaran',
          'ImportedItems', 'model ' || i,
          strftime('%Y-%m-%dT%H:%M:%fZ', '2030-01-01', '+' || (2 * i + 1) || ' seconds'), NULL,
          ${payload.commandId}
        FROM n`
      const trail = yield* client.activity.recent().pipe(marcus)
      // The 600 newest are these; the page is the 500 newest of them, the model's line of each second pair first.
      const expected = A.flatMap(A.reverse(A.range(51, 300)), (i) => [`model ${i}`, `own ${i}`])
      expect(A.map(trail, (line) => line.detail)).toEqual(expected)
    })
  )
})
