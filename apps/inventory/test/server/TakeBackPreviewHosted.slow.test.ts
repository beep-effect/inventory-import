/**
 * `TakeBackPreview` hosted on D1: the messy sample confirmed through the app, as a person confirms it, its items written
 * by the catalog's model, and then what a take-back would do now asked through the member's Api of the models the app
 * hosts on the test database (`CatalogStoresD1`, which gives the query `TakeBackPreviewStoreD1`), against the
 * `takeBack` today's import view answers for the same import. The one thing not to break: the query answers what the
 * Result step reads today, number for number and item for item. After a member edit the projection must keep
 * that item, and the other organization must still read the import as missing.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import type { SchemaError } from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  DraftMoved,
  RevisionAhead,
  UploadNotFound,
  ImportNotFound as ViewNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportNotFound, NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import type { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { editAsMarcus, itemsAs } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

/** `TakeBackPreview` as the member named reads it now, waiting for nothing. */
const previewOf = Effect.fn("test.previewOf")(function* (input: {
  readonly importId: ImportId
  readonly memberId: string
}): Effect.fn.Return<TakeBackPreviewRead, ImportNotFound, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  return yield* member
    .TakeBackPreview(
      { importId: input.importId },
      { headers: R.singleton(actingAsHeader, input.memberId), atLeast: [] }
    )
    .pipe(
      as(input.memberId),
      Effect.catchIf((error) => !ImportNotFound.is(error), Effect.die)
    )
})

layer(TypedApp)("TakeBackPreview hosted on D1, beside today's import view", (it) => {
  it.effect(
    "the messy sample confirmed: the member's Api answers what today's view says a take-back would do",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Cause.NoSuchElementError
      | SchemaError
      | FileProblem
      | AcceptsTakenBack
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ViewNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"imports"> | Models | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const committed = yield* client.imports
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
      // Today's confirm answered its result: what follows reads the import it wrote.
      yield* Effect.fromOption(committed.result)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })

      const today = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      const preview = yield* previewOf({ importId: staged.id, memberId: "mem_marcus" })
      expect([preview.removable, preview.restorable, preview.changedCount, preview.keptCount]).toEqual([155, 0, 0, 0])
      expect({
        removable: preview.removable,
        restorable: preview.restorable,
        changed: preview.changed,
        changedCount: preview.changedCount,
        kept: preview.kept,
        keptCount: preview.keptCount
      }).toEqual({
        removable: today.takeBack.removable,
        restorable: today.takeBack.restorable,
        changed: today.takeBack.changed,
        changedCount: today.takeBack.changedCount,
        kept: today.takeBack.kept,
        keptCount: today.takeBack.keptCount
      })
      expect(preview.changedCreatedCount + preview.changedReplacedCount).toBe(preview.changedCount)

      const first = yield* Effect.head(itemsAs("mem_marcus"))
      const name = "Edited after confirmation"
      yield* editAsMarcus(ItemEdit.make(Struct.assign(first, { name })))
      const edited = yield* previewOf({ importId: staged.id, memberId: "mem_marcus" })
      expect([edited.removable, edited.changedCount]).toEqual([154, 1])
      expect(A.map(edited.changed, (item) => [item.sku, item.name])).toEqual([[first.sku, name]])
      expect([edited.changedCreatedCount, edited.changedReplacedCount]).toEqual([1, 0])
      expect(edited.changedCreatedCount + edited.changedReplacedCount).toBe(edited.changedCount)

      const refused = yield* previewOf({ importId: staged.id, memberId: "mem_tom" }).pipe(Effect.flip, Effect.orDie)
      expect(refused.reason).toEqual(NoImportThere)
    })
  )
})
