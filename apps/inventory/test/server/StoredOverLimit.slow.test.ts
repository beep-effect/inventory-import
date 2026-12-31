/**
 * An import stored with more rows than a new one may have, on the real handlers, the catalog's model and a fresh D1:
 * it opens with every row, takes one decision for all but a few of them, confirms, is taken back, and is removed. The
 * one thing not to break: the limit is on what an upload sends, so no read of a stored import knows it.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as SqlClient from "effect/sql/SqlClient"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"
import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models, StageUploadOverCatalog } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as, testOrigin } from "./support/app.ts"
import { delivering } from "./support/delivering.ts"
import { stage } from "./support/files.ts"
import { marcus as marcusMember } from "./support/members.ts"
import { itemsTakenBack } from "./support/model.ts"
import { pressed, removeOf, takeBackOf } from "./support/press.ts"
import { resultShown } from "./support/resultShown.ts"
import { itemsAs } from "./support/stored.ts"

const rowCount = maxStagedRows + 10
const imported = 5
const leftOut = rowCount - imported
const marcus = as(marcusMember.id)
const headers = R.singleton(actingAsHeader, marcusMember.id)

const fileOf = (fileName: string) =>
  new File(
    [
      A.join(
        [
          "sku,name,category,uom,unit_cost,quantity_on_hand",
          ...A.makeBy(rowCount, (n) => `LRG-${Str.padStart(4, "0")(`${n}`)},Oak Crate,Packaging,EA,2,10`)
        ],
        "\n"
      )
    ],
    fileName
  )

type StoringErrors =
  | FileProblem
  | StorageUnavailable
  | Cause.NoSuchElementError
  | Effect.Error<ReturnType<StageUpload["Service"]["stage"]>>

/** Stores `fileName` as an import of `rowCount` rows: what the endpoints do past their check of the number of rows. */
const storedLarge = Effect.fn("test.storedLarge")(function* (
  fileName: string
): Effect.fn.Return<ImportId, StoringErrors, ImportStore | Models | SqlClient.SqlClient | Scope.Scope> {
  const table = yield* stage(fileOf(fileName))
  const { rows, ...head } = table
  const pieces = A.chunksOf(rows, chunkRows)
  const store = yield* ImportStore
  const begun = yield* store.beginUpload(
    StagedHead.make(head),
    marcusMember,
    UploadKey.make(SecureRandom.uuidV4Unsafe()),
    {
      rowCount,
      chunkCount: pieces.length
    }
  )
  const id = yield* Effect.fromResult(begun)
  const server = yield* (yield* Models).catalogServer
  yield* server
    .BeginUpload({ uploadId: id, rows: rowCount, pieces: pieces.length }, { headers })
    .pipe(Effect.orDie, marcus)
  const upload = yield* Effect.flatMap(store.findUpload(id, marcusMember), Effect.fromOption)
  yield* Effect.forEach(pieces, (piece, seq) => store.putChunk(upload, marcusMember, seq, piece), {
    concurrency: 1,
    discard: true
  })
  const context = yield* Layer.build(StageUploadOverCatalog)
  // The staging is sent as whoever the request it runs in names.
  const request = HttpServerRequest.fromWeb(new Request(testOrigin, { headers }))
  yield* Context.get(context, StageUpload)
    .stage({ upload, table, actor: marcusMember })
    .pipe(delivering, marcus, Effect.provideService(HttpServerRequest.HttpServerRequest, request))
  return id
})

/** Leaves out every row but the first `imported`, as one act, and waits until the review reads it. */
const leaveOutTheRest = Effect.fn("test.leaveOutTheRest")(function* (
  id: ImportId
): Effect.fn.Return<void, S.SchemaError, Models | SqlClient.SqlClient | Scope.Scope> {
  const member = yield* (yield* Models).catalogMember
  const rows = yield* GroupRows.encodeEffect([A.makeBy(leftOut, (n) => `row-${n + imported + 2}`)])
  const decided = yield* member
    .DecideGroup(
      {
        importId: id,
        step: "leave-out-the-rest",
        opening: 0,
        seen: 0,
        madeOn: 0,
        patch: '[{"kind":"LeaveOut"}]',
        rows,
        count: leftOut,
        label: "Leave out the rest",
        redoes: O.none(),
        notice: ""
      },
      { headers }
    )
    .pipe(Effect.orDie)
  yield* member.ImportReview({ importId: id }, { atLeast: decided.commits, headers }).pipe(Effect.orDie, delivering)
}, Effect.scoped)

type Imports = TestClient["imports"]
type Needs = TestApiNeeds<"imports"> | ImportStore | Models | SqlClient.SqlClient | Scope.Scope

layer(TypedApp)("an import stored with more rows than a new one may have", (it) => {
  // Breaks when the table's rows, a person's decisions or a confirm are bounded by what a new upload may send.
  it.effect(
    "opens with every row, keeps a decision for more rows than one upload holds, confirms and is taken back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | StoringErrors
      | S.SchemaError
      // literal-case: HttpApi endpoint names.
      | Effect.Error<ReturnType<Imports["table" | "get" | "commit" | "takeBack"]>>,
      Needs
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const id = yield* storedLarge("stored_before.csv")
      const params = { id }
      const opened = yield* client.imports.table({ params }).pipe(marcus)
      expect(opened.rows).toHaveLength(rowCount)

      yield* leaveOutTheRest(id)
      const decided = yield* client.imports.get({ params, query: { row: [] } }).pipe(marcus)
      expect(R.size(decided.decisions)).toBe(leftOut)
      expect(leftOut).toBeGreaterThan(maxStagedRows)

      yield* client.imports.commit({ params, payload: ConfirmRequest.make(pressed(decided)) }).pipe(marcus, delivering)
      const { view, result } = yield* resultShown({ client, importId: id, memberId: marcusMember.id })
      expect([result.created, result.notImported]).toEqual([imported, leftOut])

      const back = yield* client.imports.takeBack({ params, payload: takeBackOf(view) }).pipe(marcus, delivering)
      expect(back.status).toBe("TakenBack")
      yield* itemsTakenBack({ importId: id, memberId: marcusMember.id })
      const remaining = yield* itemsAs(marcusMember.id)
      expect(A.filter(remaining, ({ sku }) => Str.startsWith("LRG-")(sku))).toEqual([])
    })
  )

  it.effect(
    "is removed while it is open",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      // literal-case: HttpApi endpoint names.
      StoringErrors | Effect.Error<ReturnType<Imports["get" | "remove"]>> | ImportView,
      Needs
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const id = yield* storedLarge("stored_and_removed.csv")
      const get = client.imports.get({ params: { id }, query: { row: [] } }).pipe(marcus)
      const open = yield* get
      expect(open.rowCount).toBe(rowCount)
      yield* client.imports.remove({ params: { id }, payload: removeOf(open) }).pipe(marcus)
      const gone = yield* Effect.flip(get)
      expect(ImportNotFound.is(gone)).toBe(true)
    })
  )
})
