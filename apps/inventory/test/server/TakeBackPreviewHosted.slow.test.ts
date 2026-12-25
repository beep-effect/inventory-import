/**
 * `TakeBackPreview` hosted on D1: the messy sample confirmed through the app, as a person confirms it, its items written
 * by the catalog's model, and then what a take-back would do now asked through the member's Api of the models the app
 * hosts on the test database (`CatalogStoresD1`, which gives the query `TakeBackPreviewStoreD1`), against what the
 * import store says from its own tables (`takeBackState`) and what the import's view answers. The one thing not to
 * break: all three agree, number for number and item for item. After a member edit the projection must keep that item,
 * and the other organization must still read the import as missing.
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
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  UploadNotFound,
  ImportNotFound as ViewNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportNotFound, NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { resultWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { editAsMarcus, itemsAs } from "./support/stored.ts"
import { takeBackNamed } from "./support/takeBackNamed.ts"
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

layer(TypedApp)("TakeBackPreview hosted on D1, beside the import store and the import's view", (it) => {
  it.effect(
    "the messy sample confirmed: the member's Api answers what the import store and the view say a take-back would do",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Cause.NoSuchElementError
      | SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ViewNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | DraftMoved
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"imports"> | ImportStore | Models | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const committed = yield* client.imports
        .commit({
          params: { id: staged.id },
          payload: ConfirmRequest.make(pressed(staged))
        })
        .pipe(marcus)
      // The confirm answered its result: what follows reads the import it wrote.
      yield* Effect.fromOption(committed.result)
      yield* resultWritten({ importId: staged.id, memberId: "mem_marcus" })

      const view = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      const imports = yield* ImportStore
      const state = yield* imports.takeBackState(staged.id, OrganizationId.make("org_prairie"))
      const preview = yield* previewOf({ importId: staged.id, memberId: "mem_marcus" })
      expect([preview.removable, preview.restorable, preview.changedCount, preview.keptCount]).toEqual([155, 0, 0, 0])
      expect(takeBackNamed(preview)).toEqual(takeBackNamed(state))
      expect(TakeBackPreviewRead.toState(preview)).toEqual(view.takeBack)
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
