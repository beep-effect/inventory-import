/**
 * An import the catalog's model has no record of (staged in D1 before the model ran, or put there another way) is not
 * confirmed: nobody can judge the press, so it is refused, nothing is written, and the answer says to load the file
 * again. One confirmed before the model ran is still taken back, reopened and removed through D1. The model holds
 * nothing of either afterwards, and every count is read from what D1 stored.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AlreadyImported,
  DraftBusy,
  ImportKept,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftMoved, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { confirmedBeforeTheModel } from "./support/confirmedBefore.ts"
import { stage } from "./support/files.ts"
import { marcus as marcusMember } from "./support/members.ts"
import { statusOf } from "./support/model.ts"
import { pressed, removeOf, takeBackOf } from "./support/press.ts"
import { storedItems } from "./support/stored.ts"
import { stagedBeforeTheModel } from "./support/upload.ts"

/** What a case here may fail with: the client's calls and the staging of the file. */
type Failure =
  | S.SchemaError
  | FileProblem
  | Forbidden
  | NotSignedIn
  | StorageUnavailable
  | ImportNotFound
  | ImportView
  | UploadNotFound
  | ImportKept
  | AlreadyImported
  | DraftBusy
  | DraftMoved
  | BadRequestProblem
  | RequestRejected
  | InternalServerErrorProblem
  | CrossSiteRequest
  | HttpClientError

layer(TypedApp)("an import the catalog's model has no record of (host-18)", (it) => {
  it.effect(
    "is not confirmed: the press is refused with the words of its page, to load the file again, and nothing is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const id = yield* stagedBeforeTheModel({ client, table, member: marcusMember }).pipe(marcus)
      const staged = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(marcus)
      expect(staged.legacyReview).toBe(true)
      const before = yield* client.activity.recent().pipe(marcus)

      const refused = yield* client.imports
        .commit({ params: { id }, payload: ConfirmRequest.make(pressed(staged)) })
        .pipe(marcus, Effect.flip)
      expect(refused).toEqual(
        DraftMoved.make({
          detail: ReviewFailure.cases.StartedBeforeUpdate.make({ fileName: "items_clean.csv" }),
          change: staged.change,
          revision: staged.revision
        })
      )

      // Nothing is written: no item, no line in Activity of an import or a failed one, and the import open as it was.
      const stored = yield* storedItems("org_prairie")
      expect(stored).toEqual([])
      const after = yield* client.activity.recent().pipe(marcus)
      expect(after).toEqual(before)
      const still = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(marcus)
      expect([still.status, still.revision, still.legacyReview]).toEqual(["Open", staged.revision, true])
      const unrecorded = yield* statusOf({ importId: id, memberId: "mem_marcus" })
      assertNone(unrecorded)
    })
  )

  it.effect(
    "confirmed before the model ran, is taken back, reopened and removed as before, and the model still holds nothing of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      // Sent as the browser sends it, then finished in D1 alone: no `ImportStaged` in the model.
      const id = yield* stagedBeforeTheModel({ client, table, member: marcusMember }).pipe(marcus)
      const unrecorded = yield* statusOf({ importId: id, memberId: "mem_marcus" })
      assertNone(unrecorded)

      const written = yield* confirmedBeforeTheModel({ id, member: marcusMember })
      expect(written.kind).toBe("Confirmed")
      const confirmed = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(marcus)
      const stored = yield* storedItems("org_prairie")
      expect(confirmed.status).toBe("Imported")
      expect(stored.length).toBeGreaterThan(0)

      const back = yield* client.imports.takeBack({ params: { id: id }, payload: takeBackOf(confirmed) }).pipe(marcus)
      expect(back.status).toBe("TakenBack")
      const left = yield* storedItems("org_prairie")
      expect(left).toEqual([])

      const reopened = yield* client.imports.reopen({ params: { id: id } }).pipe(marcus)
      expect(reopened.status).toBe("Open")
      yield* client.imports.remove({ params: { id: id }, payload: removeOf(reopened) }).pipe(marcus)
      const gone = yield* client.imports.get({ query: { row: [] }, params: { id: id } }).pipe(marcus, Effect.flip)
      expect(ImportNotFound.is(gone)).toBe(true)
      const after = yield* statusOf({ importId: id, memberId: "mem_marcus" })
      assertNone(after)
    })
  )
})
