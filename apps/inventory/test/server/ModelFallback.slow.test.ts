/**
 * An import the catalog's model has no record of (staged in D1 before the model ran, or put there another way) is
 * confirmed, taken back, reopened and removed as before: each endpoint writes today's D1 write and logs the press
 * (Benjamin, 2026-11-30). The one thing not to break: only "no record" falls back; the model still holds nothing of
 * the import afterwards, and every count is read from what D1 stored.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportKept,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { itemsOfRow, needsAtStart } from "@inventory/catalog-domain/Review/Review.rules"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { statusOf } from "./support/model.ts"
import { pressed, removeOf, takeBackOf } from "./support/press.ts"
import { beginUpload, sendChunk } from "./support/upload.ts"

// A seeded member of a seeded organization (seeds/organizations.sql), as the store takes the person who finished it.
const marcusMember = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Bell",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

layer(TypedApp)("an import the catalog's model has no record of (host-18)", (it) => {
  it.effect(
    "is confirmed, taken back, reopened and removed as before, and the model still holds nothing of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | ImportNotFound
      | ImportView
      | UploadNotFound
      | ImportKept
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"items" | "imports"> | Models | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      // Sent as the browser sends it, then finished in D1 alone: no `ImportStaged` in the model.
      const begun = yield* beginUpload({ client, table, key: O.none() }).pipe(marcus)
      yield* Effect.forEach(begun.chunks, (_, seq) => sendChunk({ client, id: begun.id, chunks: begun.chunks, seq }), {
        concurrency: 1,
        discard: true
      }).pipe(marcus)
      const store = yield* ImportStore
      const pending = yield* store.findUpload(begun.id, marcusMember)
      assertTrue(O.isSome(pending), "expected the upload's pieces stored in D1")
      yield* store.finishUpload(pending.value, marcusMember, needsAtStart({ table, itemsOf: itemsOfRow }))
      const unrecorded = yield* statusOf({ importId: begun.id, memberId: "mem_marcus" })
      assertNone(unrecorded)

      const staged = yield* client.imports.get({ params: { id: begun.id } }).pipe(marcus)
      const confirmed = yield* client.imports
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
      const stored = yield* client.items.list().pipe(marcus)
      expect(confirmed.status).toBe("imported")
      expect(stored.length).toBeGreaterThan(0)

      const back = yield* client.imports
        .takeBack({ params: { id: staged.id }, payload: takeBackOf(confirmed) })
        .pipe(marcus)
      expect(back.status).toBe("takenBack")
      const left = yield* client.items.list().pipe(marcus)
      expect(left).toEqual([])

      const reopened = yield* client.imports.reopen({ params: { id: staged.id } }).pipe(marcus)
      expect(reopened.status).toBe("open")
      yield* client.imports.remove({ params: { id: staged.id }, payload: removeOf(reopened) }).pipe(marcus)
      const gone = yield* client.imports.get({ params: { id: staged.id } }).pipe(marcus, Effect.flip)
      expect(S.is(ImportNotFound)(gone)).toBe(true)
      const after = yield* statusOf({ importId: staged.id, memberId: "mem_marcus" })
      assertNone(after)
    })
  )
})
