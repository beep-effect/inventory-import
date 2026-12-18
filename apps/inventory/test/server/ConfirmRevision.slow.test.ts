/**
 * Checks that a stale Confirm writes neither items nor the reviewer's pending row changes, and that a Confirm carrying
 * decisions of its own is refused and writes nothing. When two presses name the same revision, D1 writes only the
 * press the model recorded. The other press receives the already-imported response. Each case exercises the handlers
 * and SQL against a fresh D1 database.
 *
 * **Details**
 *
 * decision: 2026-11-30-of-two-confirms-at-once-only-the-model-s-press-is-written
 * decision: 2026-12-15-a-confirm-carrying-choices-is-refused
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import * as English from "@beep/locale/English"
import type { RequestRejected } from "@beep/locale/RequestValidation"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import {
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  DraftMoved
} from "@inventory/catalog-contract/Import/Import.rejection"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsWritten, recorded } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { itemsAs, storedItems } from "./support/stored.ts"
import { trailHolding } from "./support/trail.ts"
import { upload } from "./support/upload.ts"

const acceptComma = { "row-55": RowDecision.fromFlags({ accepted: ["unitCost"] }) }
const undoUnit = { "row-18": RowDecision.fromFlags({ reverted: ["uom"] }) }

layer(TypedApp)("a confirm names the revision its screen showed", (it) => {
  it.effect(
    "made on an older picture it is refused and writes nothing; carrying a decision of its own it is refused and writes nothing; made on the newest picture it writes every saved row",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | ImportView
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
      | Cause.NoSuchElementError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      Models | TestApiNeeds<"activity" | "imports" | "items"> | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items", "activity"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([messy], "items_messy.csv")) }).pipe(marcus)
      const params = { id: staged.id }
      const confirmOf = ({ view, set }: { readonly view: ImportView; readonly set: ConfirmRequest["set"] }) =>
        client.imports
          .commit({
            params,
            payload: ConfirmRequest.make({
              ...pressed(view),
              revision: view.revision,
              madeOn: R.map(set, () => view.revision),
              set,
              clear: []
            })
          })
          .pipe(marcus)
      // Nothing written: no item, the import open, the decisions `rows` there and no other, no import on the trail.
      const nothingWritten = Effect.fnUntraced(function* (rows: ReadonlyArray<string>): Effect.fn.Return<
        ImportView,
        | Effect.Error<ReturnType<typeof storedItems>>
        | Effect.Error<ReturnType<typeof client.imports.get>>
        | Effect.Error<ReturnType<typeof client.activity.recent>>,
        // literal-case: HttpApi group names.
        ImportStore | TestApiNeeds<"activity" | "imports" | "items">
      > {
        expect((yield* storedItems("org_prairie")).length).toBe(0)
        const open = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
        expect([open.status, open.revision, R.keys(open.decisions)]).toEqual(["Open", staged.revision, rows])
        const trail = yield* client.activity.recent().pipe(marcus)
        expect(A.filter(trail, (line) => line.action === "ImportedItems")).toEqual([])
        return open
      })
      // Dana decides a row Marcus's screen has not shown: the import's record moves on by one act.
      const theirs = yield* savedBy({ who: Members.dana, id: staged.id, set: acceptComma })
      expect(theirs).toBe(1)

      // Marcus confirms the picture he has: it is refused as moved on.
      const refused = yield* Effect.flip(confirmOf({ view: staged, set: {} }))
      expect(DraftMoved.is(refused) ? refused.revision : refused).toBe(staged.revision)
      const still = yield* nothingWritten(["row-55"])

      // On the newer picture he confirms with a decision of his own he had not sent: refused, it is saved first.
      const carried = yield* Effect.flip(confirmOf({ view: still, set: undoUnit }))
      expect(DecisionsInConfirm.is(carried)).toBe(true)
      yield* nothingWritten(["row-55"])

      // He sends his decision as the screen sends an act, reads the picture with it and confirms that: both rows go in.
      yield* savedBy({ who: Members.marcus, id: staged.id, set: undoUnit })
      const newest = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      const confirmed = yield* confirmOf({ view: newest, set: {} })
      const resultOption = confirmed.result
      assertTrue(O.isSome(resultOption), "expected result to be present")
      const result = resultOption.value
      expect([confirmed.status, result.created, result.notImported]).toEqual(["Imported", 155, 45])
      expect(A.sort(R.keys(confirmed.decisions), Order.String)).toEqual(["row-18", "row-55"])
      // One revision on, so the confirmed import is never taken for the open one it was made from.
      expect(confirmed.revision).toBe(newest.revision + 1)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const storedAt172 = yield* itemsAs("mem_marcus")
      expect(storedAt172).toHaveLength(155)
    })
  )

  it.effect(
    "the write itself refuses another revision, whatever was read before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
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
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | Cause.NoSuchElementError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      ImportStore | Models | TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const store = yield* ImportStore
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      const params = { id: staged.id }
      const before = (yield* storedItems("org_prairie")).length
      // Marcus leaves row 2 out, as the screen sends the act: the draft stays at the revision it was staged at.
      yield* savedBy({ who: Members.marcus, id: staged.id, set: { "row-2": RowDecision.fromFlags({ out: true }) } })
      const at = staged.revision
      // The write a handler would send had it read the draft at another revision than it is at.
      const now = yield* DateTime.now
      const write = (expected: number) =>
        ConfirmWrite.make({
          line: "WithTheWrite",
          stamp: stampFor(English.words.tag),
          draft: staged.id,
          fileName: staged.fileName,
          confirm: ConfirmId.make(`00000000-0000-4000-8000-00000000000${expected}`),
          expected,
          unsaved: { set: { "row-3": RowDecision.fromFlags({ out: true }) }, clear: ["row-2"] },
          plan: ConfirmPlan.make({ draft: staged.id, rows: [] }),
          itemIds: [],
          read: noItemsRead,
          audit: Activity.make({
            id: ActivityId.make(`00000000-0000-4000-8000-00000000010${expected}`),
            organizationId: OrganizationId.make("org_prairie"),
            actorId: MemberId.make("mem_marcus"),
            actorName: "Marcus Oyelaran",
            action: "ImportedItems",
            detail: "",
            agent: O.none(),
            createdAt: now
          })
        })
      const stale = yield* store.commit(write(at + 1))
      expect(stale).toEqual({ kind: "Moved", revision: at })
      const still = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      expect([still.status, still.revision, R.keys(still.decisions)]).toEqual(["Open", at, ["row-2"]])
      expect((yield* storedItems("org_prairie")).length).toBe(before)
      // On the revision the draft is at, the same write goes in, the unsent rows with it.
      const written = yield* store.commit(write(at))
      expect(written.kind).toBe("Confirmed")
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      expect([after.status, after.revision, R.keys(after.decisions)]).toEqual(["Imported", at + 1, ["row-3"]])
    })
  )

  it.effect(
    "two presses of Confirm on the same picture, sent at once: only the press the model recorded is answered and written in D1; the other is told it is already imported",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | SqlError.SqlError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports" | "items"> | Models | SqlClient.SqlClient | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "items_twice.csv")) }).pipe(marcus)
      const before = (yield* storedItems("org_prairie")).length
      const trailBefore = yield* client.activity.recent().pipe(marcus)
      const linesBefore = A.map(trailBefore, (line) => line.id)
      // Two of Marcus's tabs on the same picture, each its own press: two command ids, two plans staged for one change.
      // (The test app names one signed-in person at a time, so two people cannot press at once here.)
      const presses = A.map(["mem_marcus", "mem_marcus"] as const, (memberId) => ({
        memberId,
        payload: ConfirmRequest.make({ ...pressed(staged), revision: staged.revision, madeOn: {}, set: {}, clear: [] })
      }))
      const answers = yield* Effect.forEach(
        presses,
        ({ memberId, payload }) =>
          Effect.result(client.imports.commit({ params: { id: staged.id }, payload }).pipe(as(memberId))),
        { concurrency: 2 }
      )
      const passed = A.filter(answers, Result.isSuccess)
      const failed = A.filter(answers, Result.isFailure)
      expect([passed.length, A.map(failed, (answer) => AlreadyImported.is(answer.failure))]).toEqual([1, [true]])
      const passedAnswerOption = A.head(passed)
      assertTrue(O.isSome(passedAnswerOption), "expected passedAnswer to be present")
      const madeOption = passedAnswerOption.value.success.result
      assertTrue(O.isSome(madeOption), "expected made to be present")
      expect(madeOption.value.created).toBe(25)
      const takenOption = O.flatMap(A.findFirstIndex(answers, Result.isSuccess), (at) => A.get(presses, at))
      assertTrue(O.isSome(takenOption), "expected the answered press")
      const taken = takenOption.value

      // The model recorded the answered press's confirm, under its presser, and wrote its items once.
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.map(events, (event) => [event.tag, event.commandId, event.by])).toEqual([
        ["ImportStaged", staged.id, O.some("mem_marcus")],
        ["ImportConfirmed", taken.payload.commandId, O.some(taken.memberId)],
        ["ItemsWritten", `items-written/${taken.payload.commandId}`, O.none()]
      ])
      // D1 holds that press's confirm alone: one batch under its id and presser, its 25 items, and one line by them.
      const batches = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ id: S.String, confirmedById: S.String }),
        execute: () => sql`SELECT id, confirmedById FROM importBatch WHERE importId = ${staged.id}`
      })(undefined)
      expect(batches).toEqual([{ id: taken.payload.commandId, confirmedById: taken.memberId }])
      expect((yield* storedItems("org_prairie")).length).toBe(before + 25)
      // Its line is the model's, kept under the press it says, once the items are written.
      const isNew = (line: (typeof trailBefore)[number]) =>
        line.action === "ImportedItems" && !A.contains(linesBefore, line.id)
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, isNew)
      })
      const lines = A.filter(trail, isNew)
      expect(A.map(lines, (line) => line.actorId)).toEqual([taken.memberId])
      const records = yield* sql`SELECT actorId, action, detail, pressId, json_extract(fact, '$.created') AS created,
        json_extract(fact, '$.updated') AS updated, json_extract(fact, '$.fileName') AS fileName
        FROM importLineRow WHERE organizationId = 'org_prairie' AND id = ${O.getOrThrow(A.head(lines)).id}`
      expect(records).toEqual([
        {
          actorId: taken.memberId,
          action: "Imported",
          detail: "",
          pressId: taken.payload.commandId,
          created: 25,
          updated: 0,
          fileName: staged.fileName
        }
      ])
    })
  )
})

layer(TypedApp)("a confirm sent to the catalog's model (host-18)", (it) => {
  it.effect(
    "sent again with the same press after its answer was lost, it is answered as the first and writes once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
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
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "items"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      const params = { id: staged.id }
      const payload = ConfirmRequest.make({
        ...pressed(staged),
        revision: staged.revision,
        madeOn: {},
        set: {},
        clear: []
      })
      const first = yield* client.imports.commit({ params, payload }).pipe(marcus)
      // The same press again, as a page sends it when the first answer never reached it.
      const again = yield* client.imports.commit({ params, payload }).pipe(marcus)
      expect([again.status, again.history]).toEqual([first.status, first.history])
      expect(A.map(A.getSomes([again.result]), (result) => result.created)).toEqual([25])
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const storedAt386 = yield* itemsAs("mem_marcus")
      expect(storedAt386).toHaveLength(25)
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.map(events, (event) => [event.tag, event.commandId])).toEqual([
        ["ImportStaged", staged.id],
        ["ImportConfirmed", payload.commandId],
        ["ItemsWritten", `items-written/${payload.commandId}`]
      ])
      expect(A.map(events, (event) => event.by)).toEqual([O.some("mem_marcus"), O.some("mem_marcus"), O.none()])
    })
  )

  it.effect(
    "pressed while the import's rows are one change behind, it is answered once they catch up; never, and it writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | SqlError.SqlError
      | ImportView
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
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "items"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      // The import's rows held one change behind the model, as while `DraftRows` is still writing an act.
      const behind = (id: string) => sql`UPDATE importDraft SET draftChange = draftChange - 1 WHERE id = ${id}`
      const caughtUp = (id: string) => sql`UPDATE importDraft SET draftChange = draftChange + 1 WHERE id = ${id}`
      const confirmOf = (view: ImportView) =>
        client.imports
          .commit({
            params: { id: view.id },
            payload: ConfirmRequest.make({ ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] })
          })
          .pipe(marcus)

      // Confirmed and opened again: the model is past its first change, so the rows can be one behind it.
      const reopened = Effect.fnUntraced(function* (fileName: string): Effect.fn.Return<
        ImportView,
        | Effect.Error<ReturnType<typeof stage>>
        | Effect.Error<ReturnType<typeof upload>>
        | Effect.Error<ReturnType<typeof confirmOf>>,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "items"> | Models
      > {
        const staged = yield* upload({ client, table: yield* stage(new File([clean], fileName)) }).pipe(marcus)
        yield* confirmOf(staged)
        yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
        return yield* client.imports.reopen({ params: { id: staged.id } }).pipe(marcus)
      })
      const confirms = (id: ImportId) =>
        Effect.map(
          recorded({ importId: id, memberId: "mem_marcus" }),
          (events) => A.filter(events, (event) => event.tag === "ImportConfirmed").length
        )
      // The press's answer, with the test's clock moved on by the server's poll of the rows (25 ms) after each read of
      // the database, so the server's reads land between the steps.
      const answered = <A, E>(press: Fiber.Fiber<A, E>) =>
        press.pipe(
          Fiber.join,
          Effect.raceFirst(TestClock.adjust("25 millis").pipe(Effect.andThen(sql`SELECT 1`), Effect.forever))
        )

      // Caught up within the bound: the confirm waits, then writes. The clock does not move until the rows catch up.
      const waited = yield* reopened("items_clean.csv")
      yield* behind(waited.id)
      const pressedWhileBehind = yield* Effect.forkChild(confirmOf(waited))
      const meanwhile = yield* client.imports.get({ query: { row: [] }, params: { id: waited.id } }).pipe(marcus)
      expect([meanwhile.status, yield* confirms(waited.id)]).toEqual(["Open", 1])
      yield* caughtUp(waited.id)
      const confirmed = yield* answered(pressedWhileBehind)
      const stamps = yield* sql`SELECT locale, catalogHash FROM importBatch WHERE importId = ${waited.id}`
      expect(stamps).toEqual([stampFor(English.words.tag), stampFor(English.words.tag)])
      expect([confirmed.status, yield* confirms(waited.id)]).toEqual(["Imported", 2])

      // Never caught up: after the server's 10 seconds it is refused as still saving, and nothing is written or recorded.
      const stuck = yield* reopened("items_clean_2.csv")
      yield* behind(stuck.id)
      const pressedWhileStuck = yield* confirmOf(stuck).pipe(Effect.flip, Effect.forkChild)
      const refused = yield* answered(pressedWhileStuck)
      expect(DraftBusy.is(refused)).toBe(true)
      const still = yield* client.imports.get({ query: { row: [] }, params: { id: stuck.id } }).pipe(marcus)
      expect([still.status, yield* confirms(stuck.id)]).toEqual(["Open", 1])
    })
  )
})
