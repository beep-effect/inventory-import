/**
 * A take-back's D1 write is one batch, so a statement D1 refuses part-way leaves every stored record as the confirm left
 * it: the items, the batch's taken-back mark, the Activity line and the outcomes are written together or not at all,
 * and the failure is recorded. Pressed again once D1 accepts the delete, everything is taken back. The refusal is a
 * trigger on the test database that aborts any delete of an item, the statement the batch runs near its end
 * (decision "the take-backs batch gets a slow test now" of the verification-ladder packet).
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { RequestRejected } from "@beep/locale/RequestValidation"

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
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsTakenBack, itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { storedItems } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

/** What D1 holds of the one import a test made, counted from its tables. */
class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Int.pipe(S.annotateKey({ description: "Rows of item" })),
    itemRows: S.Int.pipe(S.annotateKey({ description: "Rows of the model's itemRow" })),
    batchesTakenBack: S.Int.pipe(S.annotateKey({ description: "Rows of importBatch marked with a take-back" })),
    tookBackLines: S.Int.pipe(S.annotateKey({ description: "Activity lines of a take-back" })),
    outcomesTakenBack: S.Int.pipe(S.annotateKey({ description: "Rows of importOutcome taken back" })),
    draft: S.String.pipe(S.annotateKey({ description: "The import draft's status" }))
  }).annotate({ description: "What D1 holds of a test's one import, counted from its tables" })
) {}
declare namespace Stored {
  export interface Encoded {
    readonly items: number
    readonly itemRows: number
    readonly batchesTakenBack: number
    readonly tookBackLines: number
    readonly outcomesTakenBack: number
    readonly draft: string
  }
}

/** The import's stored records, read in one statement. */
const stored = Effect.fn("test.takeBackBatch.stored")(function* (): Effect.fn.Return<
  ReadonlyArray<Stored>,
  SqlError.SqlError | S.SchemaError,
  SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.Void,
    Result: Stored,
    execute: () => sql`SELECT
        (SELECT count(*) FROM item) AS items,
        (SELECT count(*) FROM itemRow) AS itemRows,
        (SELECT count(*) FROM importBatch WHERE takeBackId IS NOT NULL) AS batchesTakenBack,
        (SELECT count(*) FROM activity WHERE action = 'TookBack') AS tookBackLines,
        (SELECT count(*) FROM importOutcome WHERE outcome = 'TakenBack') AS outcomesTakenBack,
        (SELECT group_concat(status) FROM importDraft) AS draft`
  })(undefined)
})

layer(TypedApp)("a take-back whose D1 batch is refused part-way", (it) => {
  it.effect(
    "stores nothing of it and records the failure; pressed again once D1 accepts, everything is taken back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | SqlError.SqlError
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
      TestApiNeeds<"activity" | "imports" | "items"> | Models | SqlClient.SqlClient | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items", "activity"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([messy], "items_messy.csv")) }).pipe(marcus)
      const params = { id: staged.id }
      const confirmed = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(staged),
            revision: staged.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const imported = yield* stored()
      expect(imported).toEqual([
        Stored.make({
          items: 155,
          itemRows: 155,
          batchesTakenBack: 0,
          tookBackLines: 0,
          outcomesTakenBack: 0,
          draft: "Imported"
        })
      ])

      // D1 refuses the batch's delete of the items, after the statements before it ran.
      yield* sql`CREATE TRIGGER take_back_refused BEFORE DELETE ON item
        BEGIN SELECT RAISE(ABORT, 'the test refuses the delete'); END`
      const refused = yield* client.imports
        .takeBack({ params, payload: takeBackOf(confirmed) })
        .pipe(marcus, Effect.exit)
      expect(Exit.findErrorOption(refused)).toEqual(O.some(StorageUnavailable.make({ during: "Write" })))
      // The model took the import back before D1 was asked: wait for its walk so it is not running under the retry.
      yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
      // Every record D1 writes in the batch is as the confirm left it. The model's own rows are not read here: that
      // the model and D1 then disagree is the subject of the goal on a take-back that does not finish.
      const afterRefusal = yield* stored()
      expect(
        A.map(afterRefusal, ({ items, batchesTakenBack, tookBackLines, outcomesTakenBack, draft }) => ({
          items,
          batchesTakenBack,
          tookBackLines,
          outcomesTakenBack,
          draft
        }))
      ).toEqual([{ items: 155, batchesTakenBack: 0, tookBackLines: 0, outcomesTakenBack: 0, draft: "Imported" }])
      const trail = yield* client.activity.recent().pipe(marcus)
      expect(
        A.map(
          A.filter(trail, (line) => line.action === "TakeBackFailed"),
          (line) => line.detail
        )
      ).toEqual(["items_messy.csv"])
      expect(A.filter(trail, (line) => line.action === "TookBackAnImport")).toHaveLength(0)
      expect((yield* storedItems("org_prairie")).length).toBe(155)

      // A read while D1 still refuses: it tries to finish the take-back the model holds, D1 refuses that batch too,
      // and the import is answered as it stands, with nothing written.
      const view = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      expect(view.status).toBe("Imported")
      // D1 accepts the delete again: the second press takes everything back.
      yield* sql`DROP TRIGGER take_back_refused`
      const back = yield* client.imports.takeBack({ params, payload: takeBackOf(view) }).pipe(marcus)
      expect(back.status).toBe("TakenBack")
      const takenBack = yield* stored()
      expect(takenBack).toEqual([
        Stored.make({
          items: 0,
          itemRows: 0,
          batchesTakenBack: 1,
          tookBackLines: 1,
          outcomesTakenBack: 155,
          draft: "TakenBack"
        })
      ])
      const after = yield* client.activity.recent().pipe(marcus)
      expect(A.filter(after, (line) => line.action === "TookBackAnImport")).toHaveLength(1)
      expect((yield* storedItems("org_prairie")).length).toBe(0)
    })
  )
})
