/**
 * The staged table asked for while `DraftRows` is held back, on D1, with the catalog's model on the memory host
 * (`heldStores`: what `DraftRows` writes waits behind a gate the test shuts and opens). The table endpoint reads the
 * import's row and pieces `DraftRows` writes, so the finish of an upload answers only once they are written, and the
 * page, which asks for the table after the finish answers, never meets "not found" because the projection is behind.
 * The one thing not to break: the finish does not answer before the rows exist, and once they do, the uploader reads
 * the table as the file staged it and a member of the other organization reads nothing.
 *
 * Said plainly: a test, not a proof. While the gate is shut the table is not there for anyone, the uploader included:
 * the decision that the staged table is read after the finish waits for `DraftRows` rejected a fallback to the pending
 * upload in that window.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import type { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { stage } from "@inventory/catalog-web/StagedFile"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, heldStores, testAppOn } from "./support/app.ts"
import { beginUpload, finishUpload, sendChunk } from "./support/upload.ts"

const host = heldStores()

class Drafts extends S.Opaque<Drafts, { readonly brand: unique symbol }>()(
  S.Struct({ n: S.Int }).annotate({ description: "How many import rows D1 holds under one file name" })
) {}

class Named extends S.Opaque<Named, { readonly brand: unique symbol }>()(
  S.Struct({ fileName: S.String }).annotate({ description: "The file name a read names" })
) {}

/** How many import rows D1 holds for the file: 0 until `DraftRows` writes the staging. */
const draftsOf = Effect.fn("test.draftsOf")(function* (
  fileName: string
): Effect.fn.Return<ReadonlyArray<Drafts>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: Named,
    Result: Drafts,
    execute: (named) => sql`SELECT COUNT(*) AS n FROM importDraft WHERE fileName = ${named.fileName}`
  })(Named.make({ fileName }))
})

/** A read of the database, which lets the server's waits and the host's deliveries run between a test's steps. */
const tick = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`SELECT 1`.pipe(Effect.orDie)
})

/** Runs `effect` while the clock moves on by 25 ms at a time, with a read of the database between. */
const delivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.forever))

type Errors =
  | S.SchemaError
  | SqlError.SqlError
  | FileProblem
  | Forbidden
  | NotSignedIn
  | StorageUnavailable
  | UploadNotFound
  | ImportNotFound
  | BadRequestProblem
  | RequestRejected
  | InternalServerErrorProblem
  | CrossSiteRequest
  | HttpClientError
  | StagedTable

layer(testAppOn(host.models))("The staged table while DraftRows is held back, on D1", (it) => {
  it.effect(
    "the finish answers only once DraftRows wrote the import, then the uploader reads the table and Northline does not",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Errors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const fileName = "items_clean_held.csv"
      const table = yield* stage(new File([clean], fileName))

      // The file sent whole; DraftRows held back, the finish records the staging and waits.
      const { id, chunks } = yield* beginUpload({ client, table, key: O.none() }).pipe(marcus)
      yield* Effect.forEach(
        A.makeBy(chunks.length, (seq) => seq),
        (seq) => sendChunk({ client, id, chunks, seq }),
        {
          concurrency: 1,
          discard: true
        }
      ).pipe(marcus)
      yield* host.draftRows.close
      const finish = yield* Effect.forkChild(finishUpload({ client, id }).pipe(marcus))
      yield* TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.repeat({ times: 40 }))
      const waiting = yield* Fiber.await(finish).pipe(Effect.timeoutOption("0 millis"))
      assertNone(waiting)
      const behind = yield* draftsOf(fileName)
      expect(behind).toEqual([Drafts.make({ n: 0 })])
      // Asked for in that window, the table is not there, for the uploader too: why the finish must not answer yet.
      const early = yield* Effect.flip(client.imports.table({ params: { id } }).pipe(marcus))
      assertTrue(ImportNotFound.is(early))

      // DraftRows delivered: the finish answers with the import, whose table is there for the uploader as staged.
      yield* host.draftRows.open
      const staged = yield* Fiber.join(finish).pipe(delivering)
      expect(staged.id).toBe(id)
      const written = yield* draftsOf(fileName)
      expect(written).toEqual([Drafts.make({ n: 1 })])
      const read = yield* client.imports.table({ params: { id: staged.id } }).pipe(marcus)
      expect(read).toEqual(table)

      // A member of the other organization asks for the same import: no such import, nothing of the file.
      const elsewhere = yield* Effect.flip(client.imports.table({ params: { id: staged.id } }).pipe(as("mem_tom")))
      assertTrue(ImportNotFound.is(elsewhere))
    })
  )
})
