/**
 * Activity reads the catalog model's confirm lines beside today's trail, on the real handlers, the catalog's model and
 * a fresh D1: a confirm the model took is said once, by the model's line, and today's confirm writes none; an import
 * the model has no record of is gone and keeps today's line; a recorded take-back shows its model line unless D1 already
 * wrote one; a press whose D1 write was refused is said once, by the model's line, once the import is finished; a press
 * once said to have failed shows that line and no model line; a removed import keeps each of its lines once, also when
 * only the model's tables hold it; and a page of both keeps the newest 500 in order. The one thing not to break: every
 * confirm and take-back is said once, and only once D1 holds it.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { StagingOutcome } from "@inventory/catalog-contract/Staging/FileProblem.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Activity } from "@inventory/kernel/Activity"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { BrowserAnswer, TestApiNeeds, TestClient, TestFetch } from "./support/app.ts"
import { TypedApp, answerAs, as, browser, signInApp, signInStart } from "./support/app.ts"
import { confirmedBeforeTheModel } from "./support/confirmedBefore.ts"
import { stage } from "./support/files.ts"
import { marcus as marcusMember } from "./support/members.ts"
import { itemsTakenBack, itemsWritten, statusOf } from "./support/model.ts"
import { pressed, removeOf, takeBackOf } from "./support/press.ts"
import { toldFailed } from "./support/toldFailed.ts"
import { trailHolding } from "./support/trail.ts"
import { stagedBeforeTheModel, upload } from "./support/upload.ts"

/** What a test here may fail with: the client's calls, the staging of the file and the SQL it reads. */
type Failure =
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<typeof stagedBeforeTheModel>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["reopen"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["remove"]>>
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
const confirmOf = (view: ImportView) => ConfirmRequest.make(pressed(view))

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
      // Staged and confirmed in D1 alone, as before the model ran: no `ImportStaged` and no confirm in the model.
      const id = yield* stagedBeforeTheModel({ client, table, member: marcusMember }).pipe(marcus)
      yield* confirmedBeforeTheModel({ id, member: marcusMember })
      const unrecorded = yield* statusOf({ importId: id, memberId: "mem_marcus" })
      assertNone(unrecorded)

      // The import is gone from the app. What was done stays in the organization's trail.
      const gone = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(marcus, Effect.flip)
      expect(ImportNotFound.is(gone)).toBe(true)
      const trail = yield* client.activity.recent().pipe(marcus)
      expect(A.filter(trail, importedFrom("fallback.csv")).length).toBe(1)
      const own = yield* ownLines({ actions: ["Imported", "ImportedItems"], fileName: "fallback.csv" })
      expect(own).toBe(1)
    })
  )
})

layer(TypedApp)("a confirm, then a take-back, both taken by the model", (it) => {
  it.effect(
    "shows one model line per press and keeps the original counts if a historical take-back already has a line",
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
      expect(own).toBe(0)
      const oldId = SecureRandom.uuidV4Unsafe()
      yield* sql`INSERT INTO activity (organizationId,id,actorId,actorName,action,detail,createdAt,fact)
        SELECT organizationId,${oldId},takenBackById,takenBackByName,'TookBack','',takenBackAt,
          json_object('_tag','TookBack','fileName','both.csv','removed',24,'restored',0,'kept',1)
        FROM importBatch WHERE organizationId = 'org_prairie' AND importId = ${staged.id}`
      const past = yield* client.activity.recent().pipe(marcus)
      expect(A.filter(past, tookBack)).toMatchObject([
        { id: oldId, detail: "both.csv: removed 24 items, kept 1 that had changed since" }
      ])
    })
  )
})

/**
 * `fileName` staged and pressed by Marcus while D1 refuses the insert of its items: the model takes the press, nothing
 * of it is in D1, and D1 writes again afterwards. Answers the page's client, the import and the press.
 */
const pressedAndRefused = Effect.fn("test.pressedAndRefused")(function* (fileName: string): Effect.fn.Return<
  { readonly client: TestClient; readonly staged: ImportView; readonly payload: ConfirmRequest },
  Failure,
  // literal-case: HttpApi group names.
  TestApiNeeds<"activity" | "imports"> | SqlClient.SqlClient
> {
  const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
  const sql = yield* SqlClient.SqlClient
  const marcus = as("mem_marcus")
  const table = yield* stage(new File([clean], fileName))
  const staged = yield* upload({ client, table }).pipe(marcus)
  const payload = confirmOf(staged)
  yield* sql`CREATE TRIGGER confirm_refused BEFORE INSERT ON item
    BEGIN SELECT RAISE(ABORT, 'the test refuses the insert'); END`
  const answered = yield* client.imports.commit({ params: { id: staged.id }, payload }).pipe(marcus)
  yield* sql`DROP TRIGGER confirm_refused`
  expect([answered.status, O.isNone(answered.result)]).toEqual(["Imported", true])
  return { client, staged, payload }
})

// decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
layer(TypedApp, { buildPerTest: true })("a confirm the model took whose D1 write is refused", (it) => {
  it.effect(
    "is said once, by the model's line, and never as failed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const { client, staged } = yield* pressedAndRefused("finished.csv")
      const marcus = as("mem_marcus")
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      // The next read of the import finishes it, and Activity then says it.
      const finished = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      const result = yield* Effect.fromOption(finished.result)
      expect([finished.status, result.created]).toEqual(["Imported", 25])
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, importedFrom("finished.csv"))
      })
      expect(A.filter(trail, importedFrom("finished.csv")).length).toBe(1)
      expect(A.filter(trail, (line) => line.action === "ImportFailed")).toEqual([])
      const own = yield* ownLines({ actions: ["Imported", "ImportedItems"], fileName: "finished.csv" })
      expect(own).toBe(0)
    })
  )

  it.effect(
    "once said to have failed, shows that line and no model line; the next press shows one",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | ImportStore | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const { client, staged, payload } = yield* pressedAndRefused("refused.csv")
      const marcus = as("mem_marcus")
      yield* toldFailed({ id: staged.id, confirm: payload.commandId, member: marcusMember })
      // A line naming the refused press, as the model writes one for a press it took.
      yield* sql`INSERT INTO importLineRow (organizationId, id, actorId, actorName, action, detail, createdAt, fact,
        pressId) VALUES ('org_prairie', '00000000-0000-4000-9000-000000000001', 'mem_marcus', 'Marcus Oyelaran',
        'ImportedItems', 'refused.csv: the refused press', '2030-01-01T00:00:00.000Z', NULL, ${payload.commandId})`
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

const cleanAuditHeaders = [
  "sku",
  "name",
  "description",
  "category",
  "uom",
  "unit_cost",
  "quantity_on_hand",
  "reorder_point",
  "is_active",
  "lot_tracked",
  "tags",
  "first_received_on",
  "discontinued_on",
  "dimensions",
  "vendors"
] as const

const cleanAuditRowWith = (input: { readonly sku: string; readonly name: string }) =>
  [
    input.sku,
    input.name,
    "Temporary operator audit check item.",
    "components",
    "EA",
    "12.50",
    "10",
    "2",
    "true",
    "false",
    "",
    "2026-01-01",
    "",
    "",
    ""
  ] as const

const oneRowCsv = (input: { readonly sku: string; readonly name: string }): string =>
  `${A.join(cleanAuditHeaders, ",")}\n${A.join(cleanAuditRowWith(input), ",")}`

const columnLetter = (index: number): string => String.fromCharCode(65 + index)

const preRemoveAuditActions = ["UploadedAFile", "ImportedItems", "TookBackAnImport", "ReopenedAnImport"] as const

const postRemoveAuditActions = [
  "UploadedAFile",
  "ImportedItems",
  "TookBackAnImport",
  "ReopenedAnImport",
  "RemovedAnImport"
] as const

const trailHasConfirmFor =
  (fileName: string) =>
  (line: AuditTrail.Encoded[number]): boolean =>
    line.action === "ImportedItems" && Str.includes(fileName)(line.detail)

const hasOperatorAuditAction = (input: {
  readonly lines: AuditTrail.Encoded
  readonly action: string
  readonly fileName: string
}): boolean =>
  A.some(
    input.lines,
    (line) =>
      line.action === input.action &&
      line.actorName === "Marcus Oyelaran" &&
      line.operator === "Dana Whitfield" &&
      Str.includes(input.fileName)(line.detail)
  )

const waitUntil = Effect.fnUntraced(function* <A, E, R>(input: {
  readonly read: Effect.Effect<A, E, R>
  readonly until: (value: A) => boolean
  readonly times: number
}): Effect.fn.Return<A, E, R> {
  const first = yield* input.read
  if (input.until(first)) return first
  return yield* TestClock.adjust("25 millis").pipe(
    Effect.andThen(Effect.yieldNow),
    Effect.andThen(input.read),
    Effect.repeat({ until: input.until, times: input.times })
  )
})

const pressWithLatest = Effect.fnUntraced(function* (input: {
  readonly send: ReturnType<typeof browser>["send"]
  readonly importId: ImportId
  // literal-case: HTTP method names.
  readonly method: "POST" | "DELETE"
  readonly pathSuffix: string
  readonly commandId: string
}): Effect.fn.Return<BrowserAnswer, Cause.NoSuchElementError | S.SchemaError, TestFetch> {
  const viewAnswer = yield* input.send(`/api/v1/imports/${input.importId}`, {
    method: "GET",
    body: O.none(),
    extra: {}
  })
  if (viewAnswer.status !== 200) return viewAnswer
  const view = yield* ImportView.decodeUnknownEffect(viewAnswer.json)
  const press = yield* Effect.fromOption(view.press)
  return yield* input.send(`/api/v1/imports/${input.importId}${input.pathSuffix}`, {
    method: input.method,
    body: O.some({ commandId: input.commandId, seen: press.seen }),
    extra: {}
  })
})

const retryPress = (input: {
  readonly send: ReturnType<typeof browser>["send"]
  readonly importId: ImportId
  // literal-case: HTTP method names.
  readonly method: "POST" | "DELETE"
  readonly pathSuffix: string
}) =>
  waitUntil({
    read: pressWithLatest({
      send: input.send,
      importId: input.importId,
      method: input.method,
      pathSuffix: input.pathSuffix,
      commandId: SecureRandom.uuidV4Unsafe()
    }),
    until: (answer) => answer.status !== 409,
    times: 200
  })

const retryReopen = (input: { readonly send: ReturnType<typeof browser>["send"]; readonly importId: ImportId }) =>
  waitUntil({
    read: input.send(`/api/v1/imports/${input.importId}/reopen`, {
      method: "POST",
      body: O.none(),
      extra: {}
    }),
    until: (answer) => answer.status !== 409,
    times: 200
  })

const setupOperatorUploadConfirm = Effect.fnUntraced(function* (input: {
  readonly ip: string
  readonly fileName: string
  readonly sku: string
}): Effect.fn.Return<
  {
    readonly operatorBrowser: ReturnType<typeof browser>
    readonly id: ImportId
    readonly commandId: ConfirmId
    readonly readTrail: Effect.Effect<AuditTrail.Encoded, Cause.NoSuchElementError | S.SchemaError, TestFetch>
  },
  Cause.NoSuchElementError | FileProblem | S.SchemaError,
  TestFetch
> {
  yield* DateTime.nowUnsafe().pipe(DateTime.toEpochMillis, TestClock.setTime)
  const operatorBrowser = browser(input.ip)
  const signedIn = yield* operatorBrowser.signIn("dana@example-works.test")
  expect(signedIn.status).toBe(200)
  const impersonated = yield* operatorBrowser.send("/api/auth/admin/impersonate-user", {
    method: "POST",
    body: O.some({ userId: "usr_marcus" }),
    extra: {}
  })
  expect(impersonated.status).toBe(200)
  const activeOrg = yield* operatorBrowser.send("/api/auth/organization/set-active", {
    method: "POST",
    body: O.some({ organizationId: "org_prairie" }),
    extra: {}
  })
  expect(activeOrg.status).toBe(200)

  const begun = yield* operatorBrowser.send("/api/v1/imports/uploads", {
    method: "POST",
    body: O.some({
      key: `operator-model-audit-${SecureRandom.uuidV4Unsafe()}`,
      head: {
        fileName: input.fileName,
        kind: "Csv",
        sheet: null,
        headerRowNumber: 1,
        columns: A.map(cleanAuditHeaders, (label, index) => ({
          index,
          letter: columnLetter(index),
          label
        })),
        notes: []
      },
      rowCount: 1,
      chunkCount: 1
    }),
    extra: {}
  })
  expect(begun.status).toBe(200)
  const started = yield* S.decodeUnknownEffect(S.Struct({ id: ImportId }).pipe(StagingOutcome, S.toCodecJson))(
    begun.json
  )
  const { id } = yield* Effect.fromResult(started)

  const chunked = yield* operatorBrowser.send(`/api/v1/imports/uploads/${id}/chunks`, {
    method: "PUT",
    body: O.some({
      seq: 0,
      rows: [
        {
          rowNumber: 2,
          cells: A.map(cleanAuditRowWith({ sku: input.sku, name: "Operator Audit Bolt" }), (text) => ({ text }))
        }
      ]
    }),
    extra: {}
  })
  expect(chunked.status).toBe(200)

  const finishedAnswer = yield* operatorBrowser.send(`/api/v1/imports/uploads/${id}/finish`, {
    method: "POST",
    body: O.none(),
    extra: {}
  })
  expect(finishedAnswer.status).toBe(200)
  const finished = yield* S.decodeUnknownEffect(ImportView.pipe(StagingOutcome, S.toCodecJson))(finishedAnswer.json)
  const finishedView = yield* Effect.fromResult(finished)
  const stagedPress = yield* Effect.fromOption(finishedView.press)

  const commandId = ConfirmId.make(SecureRandom.uuidV4Unsafe())
  const committedAnswer = yield* operatorBrowser.send(`/api/v1/imports/${id}/commit`, {
    method: "POST",
    body: O.some({
      commandId,
      seen: stagedPress.seen,
      shown: stagedPress.shown
    }),
    extra: {}
  })
  expect(committedAnswer.status).toBe(200)
  const confirmed = yield* ImportView.decodeUnknownEffect(committedAnswer.json)
  expect(confirmed.status).toBe("Imported")

  const readTrail = Effect.flatMap(
    operatorBrowser.send("/api/v1/activity", { method: "GET", body: O.none(), extra: {} }),
    answerAs(AuditTrail)
  )
  return { operatorBrowser, id, commandId, readTrail }
})

layer(signInApp({ ...signInStart, settings: { AUTH_OPERATOR_EMAILS: "dana@example-works.test" } }), {
  timeout: "60 seconds"
})("an operator signed in as a person", (it) => {
  it.effect(
    "records operator attribution through the catalog model across upload, confirm, take-back, reopen and remove",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | FileProblem | S.SchemaError | SqlError.SqlError,
      TestFetch | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const fileName = "operator_model_audit.csv"
      const { operatorBrowser, id, readTrail } = yield* setupOperatorUploadConfirm({
        ip: "10.0.0.41",
        fileName,
        sku: "OPA-9992"
      })

      const afterCommitTrail = yield* waitUntil({
        read: readTrail,
        until: (lines) =>
          hasOperatorAuditAction({ lines, action: "UploadedAFile", fileName }) &&
          hasOperatorAuditAction({ lines, action: "ImportedItems", fileName }),
        times: 1000
      })
      expect(hasOperatorAuditAction({ lines: afterCommitTrail, action: "UploadedAFile", fileName })).toBe(true)
      expect(hasOperatorAuditAction({ lines: afterCommitTrail, action: "ImportedItems", fileName })).toBe(true)

      const takenBackAnswer = yield* retryPress({
        send: operatorBrowser.send,
        importId: id,
        method: "POST",
        pathSuffix: "/take-back"
      })
      expect(takenBackAnswer.status).toBe(200)
      const takenBackView = yield* ImportView.decodeUnknownEffect(takenBackAnswer.json)
      expect(takenBackView.status).toBe("TakenBack")

      const readModelLines = SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ action: S.String, operator: S.NullOr(S.String) }),
        execute: () => sql`SELECT action, operator FROM importLineRow
          WHERE organizationId = 'org_prairie' AND json_extract(fact, '$.fileName') = 'operator_model_audit.csv'
          ORDER BY action ASC`
      })(undefined)
      const storedModelLines = yield* waitUntil({
        read: readModelLines,
        until: (rows) => rows.length >= 2,
        times: 1000
      })
      expect(storedModelLines).toEqual([
        { action: "Imported", operator: "Dana Whitfield" },
        { action: "TookBack", operator: "Dana Whitfield" }
      ])

      const storedImportBatches = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ confirmedOperator: S.NullOr(S.String) }),
        execute: () => sql`SELECT confirmedOperator FROM importBatch
          WHERE organizationId = 'org_prairie' AND importId = ${id}`
      })(undefined)
      expect(storedImportBatches).toEqual([{ confirmedOperator: "Dana Whitfield" }])

      const storedBatches = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ confirmedOperator: S.NullOr(S.String), takenBackOperator: S.NullOr(S.String) }),
        execute: () => sql`SELECT confirmedOperator, takenBackOperator FROM importBatchRow
          WHERE organizationId = 'org_prairie' AND importId = ${id}`
      })(undefined)
      expect(storedBatches).toEqual([{ confirmedOperator: "Dana Whitfield", takenBackOperator: "Dana Whitfield" }])

      const reopenedAnswer = yield* retryReopen({ send: operatorBrowser.send, importId: id })
      expect(reopenedAnswer.status).toBe(200)
      const reopened = yield* ImportView.decodeUnknownEffect(reopenedAnswer.json)
      expect(reopened.status).toBe("Open")

      const beforeRemoveTrail = yield* waitUntil({
        read: readTrail,
        until: (lines) =>
          A.every(preRemoveAuditActions, (action) => hasOperatorAuditAction({ lines, action, fileName })),
        times: 1000
      })
      expect(
        A.filter(
          preRemoveAuditActions,
          (action) => !hasOperatorAuditAction({ lines: beforeRemoveTrail, action, fileName })
        )
      ).toEqual([])

      const removedAnswer = yield* retryPress({
        send: operatorBrowser.send,
        importId: id,
        method: "DELETE",
        pathSuffix: ""
      })
      expect(removedAnswer.status).toBe(204)

      const fullTrail = yield* waitUntil({
        read: readTrail,
        until: (lines) =>
          A.every(postRemoveAuditActions, (action) => hasOperatorAuditAction({ lines, action, fileName })),
        times: 1000
      })
      expect(
        A.filter(postRemoveAuditActions, (action) => !hasOperatorAuditAction({ lines: fullTrail, action, fileName }))
      ).toEqual([])
      expect(A.filter(fullTrail, trailHasConfirmFor(fileName)).length).toBe(1)
    })
  )

  it.effect(
    "keeps operator attribution on removal even when both importLineRow and importBatchRow are absent, with no double if importLineRow arrives later",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | FileProblem | S.SchemaError | SqlError.SqlError,
      TestFetch | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const fileName = "operator_lag_audit.csv"
      const { operatorBrowser, id, commandId, readTrail } = yield* setupOperatorUploadConfirm({
        ip: "10.0.0.42",
        fileName,
        sku: "OPA-9993"
      })

      const storedImportBatches = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ confirmedOperator: S.NullOr(S.String) }),
        execute: () => sql`SELECT confirmedOperator FROM importBatch
          WHERE organizationId = 'org_prairie' AND importId = ${id}`
      })(undefined)
      expect(storedImportBatches).toEqual([{ confirmedOperator: "Dana Whitfield" }])

      const readModelConfirm = SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ id: S.String }),
        execute: () => sql`SELECT id FROM importLineRow
          WHERE organizationId = 'org_prairie' AND pressId = ${commandId}`
      })(undefined)
      yield* waitUntil({
        read: readModelConfirm,
        until: A.isReadonlyArrayNonEmpty,
        times: 1000
      })

      yield* sql`DELETE FROM importLineRow WHERE organizationId = 'org_prairie' AND pressId = ${commandId}`
      yield* sql`DELETE FROM importBatchRow WHERE organizationId = 'org_prairie' AND id = ${commandId}`

      const takenBackAnswer = yield* retryPress({
        send: operatorBrowser.send,
        importId: id,
        method: "POST",
        pathSuffix: "/take-back"
      })
      expect(takenBackAnswer.status).toBe(200)

      const reopenedAnswer = yield* retryReopen({ send: operatorBrowser.send, importId: id })
      expect(reopenedAnswer.status).toBe(200)

      const removedAnswer = yield* retryPress({
        send: operatorBrowser.send,
        importId: id,
        method: "DELETE",
        pathSuffix: ""
      })
      expect(removedAnswer.status).toBe(204)

      const fullTrail = yield* waitUntil({
        read: readTrail,
        until: (lines) => hasOperatorAuditAction({ lines, action: "RemovedAnImport", fileName }),
        times: 1000
      })
      const confirmLines = A.filter(fullTrail, trailHasConfirmFor(fileName))
      expect(A.map(confirmLines, (line) => ({ actorName: line.actorName, operator: line.operator }))).toEqual([
        { actorName: "Marcus Oyelaran", operator: "Dana Whitfield" }
      ])

      const lateLineId = SecureRandom.uuidV4Unsafe()
      yield* sql`INSERT INTO importLineRow (organizationId, id, actorId, actorName, action, detail, createdAt, fact,
        operator, pressId) VALUES ('org_prairie', ${lateLineId}, 'mem_marcus', 'Marcus Oyelaran',
        'ImportedItems', 'operator_lag_audit.csv: late model line', '2030-01-01T00:00:00.000Z', NULL,
        'Dana Whitfield', ${commandId})`
      const afterLate = yield* readTrail
      expect(A.filter(afterLate, trailHasConfirmFor(fileName)).length).toBe(1)
    })
  )
})

const takeBackAndReopen = Effect.fnUntraced(function* (input: {
  readonly client: Pick<TestClient, "imports">
  readonly id: ImportId
  readonly confirmed: ImportView
}): Effect.fn.Return<ImportView, Failure, Models> {
  const marcus = as("mem_marcus")
  const back = yield* input.client.imports
    .takeBack({ params: { id: input.id }, payload: takeBackOf(input.confirmed) })
    .pipe(marcus)
  expect(back.status).toBe("TakenBack")
  yield* itemsTakenBack({ importId: input.id, memberId: "mem_marcus" })
  const reopened = yield* input.client.imports.reopen({ params: { id: input.id } }).pipe(marcus)
  expect(reopened.status).toBe("Open")
  return reopened
})

const takeBackReopenAndRemove = Effect.fnUntraced(function* (
  input: Parameters<typeof takeBackAndReopen>[0]
): Effect.fn.Return<void, Failure, Models> {
  const reopened = yield* takeBackAndReopen(input)
  yield* input.client.imports.remove({ params: { id: input.id }, payload: removeOf(reopened) }).pipe(as("mem_marcus"))
})

const waitRemovedTrail = (input: { readonly client: Pick<TestClient, "activity">; readonly fileName: string }) =>
  trailHolding({
    read: input.client.activity.recent().pipe(as("mem_marcus")),
    holds: (lines) =>
      A.some(lines, (line) => line.action === "RemovedAnImport" && Str.includes(input.fileName)(line.detail))
  })

layer(TypedApp)("an import confirmed through the model and later removed", (it) => {
  it.effect(
    "keeps its confirm line once after take-back, reopen and remove, and never leaks a refused press",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const file = yield* stage(new File([clean], "removed_after_confirm.csv"))
      const staged = yield* upload({ client, table: file }).pipe(marcus)
      const refusedLineId = SecureRandom.uuidV4Unsafe()
      const refusedPressId = SecureRandom.uuidV4Unsafe()
      yield* sql`INSERT INTO importLineRow (organizationId, id, actorId, actorName, action, detail, createdAt, fact,
        pressId) VALUES ('org_prairie', ${refusedLineId}, 'mem_marcus', 'Marcus Oyelaran',
        'ImportedItems', 'removed_after_confirm.csv: the refused press', '2030-01-01T00:00:00.000Z', NULL,
        ${refusedPressId})`
      const payload = confirmOf(staged)
      const confirmed = yield* client.imports.commit({ params: { id: staged.id }, payload }).pipe(marcus)
      expect(confirmed.status).toBe("Imported")
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const beforeRemove = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, importedFrom("removed_after_confirm.csv"))
      })
      const initialLines = A.filter(beforeRemove, importedFrom("removed_after_confirm.csv"))
      expect([
        initialLines.length,
        A.some(initialLines, (line) => Str.includes("the refused press")(line.detail))
      ]).toEqual([1, false])

      yield* takeBackReopenAndRemove({ client, id: staged.id, confirmed })
      const afterRemove = yield* waitRemovedTrail({ client, fileName: "removed_after_confirm.csv" })
      expect(
        A.filter(afterRemove, (line) => tookBack(line) && Str.includes("removed_after_confirm.csv")(line.detail))
      ).toHaveLength(1)
      const keptLines = A.filter(afterRemove, importedFrom("removed_after_confirm.csv"))
      expect([keptLines.length, A.some(keptLines, (line) => Str.includes("the refused press")(line.detail))]).toEqual([
        1,
        false
      ])
    })
  )

  it.effect(
    "keeps its confirm line and its take-back line once each when only the model's tables hold it at the removal",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const fileName = "removed_model_alone.csv"
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const file = yield* stage(new File([oneRowCsv({ sku: "RMA-1001", name: "Model alone" })], fileName))
      const staged = yield* upload({ client, table: file }).pipe(marcus)
      const confirmed = yield* client.imports
        .commit({ params: { id: staged.id }, payload: confirmOf(staged) })
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const reopened = yield* takeBackAndReopen({ client, id: staged.id, confirmed })
      const ofFile = (line: Activity) => Str.includes(fileName)(line.detail)
      const saidOf = (lines: ReadonlyArray<Activity>) =>
        A.filter(lines, (line) => ofFile(line) && (line.action === "ImportedItems" || tookBack(line)))
      const before = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => saidOf(lines).length === 2
      })

      // The take-back removed the items, so nothing refers to the confirm's row any more.
      yield* sql`DELETE FROM importReplaced WHERE importId = ${staged.id}`
      yield* sql`DELETE FROM importChange WHERE importId = ${staged.id}`
      yield* sql`DELETE FROM importOutcome WHERE importId = ${staged.id}`
      yield* sql`DELETE FROM importBatch WHERE importId = ${staged.id}`
      yield* client.imports.remove({ params: { id: staged.id }, payload: removeOf(reopened) }).pipe(marcus)
      const after = yield* waitRemovedTrail({ client, fileName })
      expect(saidOf(after)).toEqual(saidOf(before))
    })
  )

  it.effect(
    "preserves the confirm line from importBatch when removed before importLineRow is written, with no double if importLineRow arrives later",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const file = yield* stage(new File([clean], "removed_before_line.csv"))
      const staged = yield* upload({ client, table: file }).pipe(marcus)
      const payload = confirmOf(staged)
      const confirmed = yield* client.imports.commit({ params: { id: staged.id }, payload }).pipe(marcus)
      expect(confirmed.status).toBe("Imported")
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, importedFrom("removed_before_line.csv"))
      })

      yield* sql`DELETE FROM importLineRow WHERE organizationId = 'org_prairie' AND pressId = ${payload.commandId}`
      yield* takeBackReopenAndRemove({ client, id: staged.id, confirmed })
      const preserved = yield* waitRemovedTrail({ client, fileName: "removed_before_line.csv" })
      expect(A.filter(preserved, importedFrom("removed_before_line.csv")).length).toBe(1)

      const lateLineId = SecureRandom.uuidV4Unsafe()
      yield* sql`INSERT INTO importLineRow (organizationId, id, actorId, actorName, action, detail, createdAt, fact,
        pressId) VALUES ('org_prairie', ${lateLineId}, 'mem_marcus', 'Marcus Oyelaran',
        'ImportedItems', 'removed_before_line.csv: late model line', '2030-01-01T00:00:00.000Z', NULL,
        ${payload.commandId})`
      const afterLateLine = yield* client.activity.recent().pipe(marcus)
      expect(A.filter(afterLateLine, importedFrom("removed_before_line.csv")).length).toBe(1)
    })
  )

  it.effect(
    "preserves both confirm lines when one member confirms two imports in the same millisecond and removes both",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const tableA = yield* stage(new File([oneRowCsv({ sku: "SMS-1001", name: "Same ms A" })], "same_ms_a.csv"))
      const tableB = yield* stage(new File([oneRowCsv({ sku: "SMS-1002", name: "Same ms B" })], "same_ms_b.csv"))
      const stagedA = yield* upload({ client, table: tableA }).pipe(marcus)
      const stagedB = yield* upload({ client, table: tableB }).pipe(marcus)

      const confirmedA = yield* client.imports
        .commit({ params: { id: stagedA.id }, payload: confirmOf(stagedA) })
        .pipe(marcus)
      const confirmedB = yield* client.imports
        .commit({ params: { id: stagedB.id }, payload: confirmOf(stagedB) })
        .pipe(marcus)
      expect([confirmedA.status, confirmedB.status]).toEqual(["Imported", "Imported"])

      const batches = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ importId: S.String, confirmedAt: S.String }),
        execute: () => sql`SELECT importId, confirmedAt FROM importBatch
          WHERE organizationId = 'org_prairie' AND importId IN (${stagedA.id}, ${stagedB.id})`
      })(undefined)
      const stamps = A.map(batches, (row) => row.confirmedAt)
      expect([batches.length, A.dedupe(stamps).length]).toEqual([2, 1])

      yield* itemsWritten({ importId: stagedA.id, memberId: "mem_marcus" })
      yield* itemsWritten({ importId: stagedB.id, memberId: "mem_marcus" })
      yield* takeBackReopenAndRemove({ client, id: stagedA.id, confirmed: confirmedA })
      yield* takeBackReopenAndRemove({ client, id: stagedB.id, confirmed: confirmedB })

      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) =>
          A.some(lines, (line) => line.action === "RemovedAnImport" && Str.includes("same_ms_a.csv")(line.detail)) &&
          A.some(lines, (line) => line.action === "RemovedAnImport" && Str.includes("same_ms_b.csv")(line.detail))
      })
      expect([
        A.filter(trail, importedFrom("same_ms_a.csv")).length,
        A.filter(trail, importedFrom("same_ms_b.csv")).length
      ]).toEqual([1, 1])
    })
  )
})
