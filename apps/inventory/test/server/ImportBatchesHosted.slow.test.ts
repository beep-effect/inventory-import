/**
 * `ImportBatches` hosted on D1: the messy sample confirmed through the app, as a person confirms it, its items written
 * by the catalog's model, and then what the projection wrote to its own tables read back through the Result step's
 * two queries on the member's Api and from the tables themselves. The one thing not to break: the counts add up to the
 * file's 200 rows, each of them has its outcome stored, and the other organization reads none of it.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import type { SchemaError } from "effect/Schema"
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

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  UploadNotFound,
  ImportNotFound as ViewNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { StoredResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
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
import { upload } from "./support/upload.ts"

/** How many of a confirm's rows have one outcome. */
class OutcomeCount extends S.Opaque<OutcomeCount, { readonly brand: unique symbol }>()(
  S.Struct({ outcome: S.String, rows: S.Int }).annotate({
    description: "How many rows of an import importOutcomeRow stores with one outcome"
  })
) {}

/** A confirm's four counts as they are stored. */
class StoredCounts extends S.Opaque<StoredCounts, { readonly brand: unique symbol }>()(
  S.Struct({ created: S.Int, updated: S.Int, already: S.Int, notImported: S.Int }).annotate({
    description: "A confirm's counts as importBatchRow stores them"
  })
) {}

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ importId: S.String }).annotate({ description: "The import a read names" })
) {}

/** Who reads, by the member the identity header names. */
type Reader = { readonly importId: ImportId; readonly memberId: string }

/** `ImportResultCounts` as the member reads it now, waiting for nothing. */
const countsOf = Effect.fn("test.countsOf")(function* (
  input: Reader
): Effect.fn.Return<ResultCounts, ImportNotFound, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  return yield* member
    .ImportResultCounts(
      { importId: input.importId },
      { headers: R.singleton(actingAsHeader, input.memberId), atLeast: [] }
    )
    .pipe(Effect.catchIf((error) => !ImportNotFound.is(error), Effect.die))
})

/** Wait until `ImportBatches` has written the confirm's counts, and answer them. */
const resultWritten = Effect.fn("test.resultWritten")(function* (
  input: Reader
): Effect.fn.Return<ResultCounts, never, Models> {
  const counts = yield* Effect.andThen(TestClock.adjust("25 millis"), Effect.scoped(countsOf(input))).pipe(
    Effect.repeat({ until: ResultCounts.guards.Written, times: 2000 }),
    Effect.orDie
  )
  assertTrue(ResultCounts.guards.Written(counts), "expected ImportBatches to write the confirm's counts")
  return counts
})

/** One page of `ImportOutcomes`, large enough for the sample's 200 rows. */
const rowsOf = Effect.fn("test.rowsOf")(function* (
  input: Reader
): Effect.fn.Return<
  { readonly entries: ReadonlyArray<RowOutcome>; readonly cursor: string | null },
  ImportNotFound,
  Models | Scope.Scope
> {
  const models = yield* Models
  const member = yield* models.catalogMember
  return yield* member
    .ImportOutcomes(
      { importId: input.importId },
      { headers: R.singleton(actingAsHeader, input.memberId), atLeast: [], take: 500 }
    )
    .pipe(Effect.catchIf((error) => !ImportNotFound.is(error), Effect.die))
})

layer(TypedApp)("ImportBatches hosted on D1", (it) => {
  it.effect(
    "the messy sample confirmed: its tables hold 200 rows whose counts add up, and the other organization reads none",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | SchemaError
      | SqlError.SqlError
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
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | D1Client.D1Client | Scope.Scope
    > {
      const sql = yield* SqlClient.SqlClient
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      yield* client.imports
        .commit({
          params: { id: staged.id },
          payload: ConfirmRequest.make(pressed(staged))
        })
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const ours: Reader = { importId: staged.id, memberId: "mem_marcus" }

      // The Result step's numbers, through the registered query, from ImportBatches' own tables.
      const counts = yield* resultWritten(ours)
      assertTrue(ResultCounts.guards.Written(counts), `expected the counts, read ${counts.kind}`)
      expect([counts.created, counts.updated, counts.already, counts.notImported, counts.takenBack]).toEqual([
        155, 0, 0, 45, 0
      ])
      expect(counts.created + counts.updated + counts.already + counts.notImported + counts.takenBack).toBe(200)
      expect(counts.rows).toBe(200)
      const page = yield* rowsOf(ours)
      expect([page.entries.length, page.cursor]).toEqual([200, null])

      // The same import in the projection's tables: the counts, then how many rows have each outcome.
      const asked = Asked.make({ importId: staged.id })
      const ownCounts = yield* SqlSchema.findAll({
        Request: Asked,
        Result: StoredCounts,
        execute: ({ importId }) =>
          sql`SELECT created, updated, already, notImported FROM importBatchRow WHERE importId = ${importId}`
      })(asked)
      expect(ownCounts).toEqual([{ created: 155, updated: 0, already: 0, notImported: 45 }])
      const outcomes = yield* SqlSchema.findAll({
        Request: Asked,
        Result: OutcomeCount,
        execute: ({ importId }) => sql`SELECT outcome, count(*) AS rows FROM importOutcomeRow
          WHERE importId = ${importId} GROUP BY outcome ORDER BY outcome`
      })(asked)
      expect(outcomes).toEqual([
        { outcome: "Created", rows: 155 },
        { outcome: "NotImported", rows: 45 }
      ])

      // The other organization reads none of it: the D1 reads the two queries are served from, asked under it. (The
      // in-process member client of this harness does not take its member from the identity header, so the refusal
      // itself is held by the stories and `ImportResultCounts.test.ts`.)
      const built = yield* Layer.build(ImportResultStoreD1)
      const results = Context.get(built, ImportResultStore)
      const theirs = { importId: staged.id, organizationId: "org_northline" }
      const theirLatest = yield* results.latest(theirs)
      const theirPage = yield* results.outcomes({ ...theirs, after: undefined, take: 500 })
      expect([StoredResult.guards.NotConfirmed(theirLatest), theirPage.entries.length]).toEqual([true, 0])
      const underTheirs = yield* SqlSchema.findAll({
        Request: Asked,
        Result: StoredCounts,
        execute: ({ importId }) => sql`SELECT created, updated, already, notImported FROM importBatchRow
          WHERE importId = ${importId} AND organizationId = 'org_northline'`
      })(asked)
      expect(underTheirs).toEqual([])
    })
  )
})
