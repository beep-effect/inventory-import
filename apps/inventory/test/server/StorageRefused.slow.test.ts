/**
 * The records not reached through a catalog endpoint (decision of 2026-12-01, "a storage failure is one kernel
 * refusal"): the real D1 import store over a database that fails every statement answers the import list's request
 * with the kernel's `StorageUnavailable`, a read, carried to the wire by the `/api/v1` identity's declared 503, and
 * nothing of the database's error in it.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as Reactivity from "effect/reactivity/Reactivity"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlError from "effect/sql/SqlError"
import * as Statement from "effect/sql/Statement"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"

import type { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, testAppAround } from "./support/app.ts"

/** What the database says when it is down: never on the wire, only in the log. */
const down = new Error("D1_ERROR: the database is unavailable")

/** Every statement's answer when the database is down. */
const sqlDown = () => Effect.fail(SqlError.SqlError.make({ reason: SqlError.UnknownError.make({ cause: down }) }))

/** A `SqlClient` whose every statement fails, as D1 does when it cannot be reached. */
const failingSql = Layer.effect(
  SqlClient.SqlClient,
  SqlClient.make({
    acquirer: Effect.succeed({
      execute: sqlDown,
      executeRaw: sqlDown,
      executeStream: () => Stream.empty,
      executeValues: sqlDown,
      executeValuesUnprepared: sqlDown,
      executeUnprepared: sqlDown
    }),
    compiler: Statement.makeCompilerSqlite(),
    driver: "test",
    spanAttributes: []
  })
).pipe(Layer.provide(Reactivity.layer))

/** A `D1` whose every statement and batch fails in SQL: nothing of a batch is stored. */
const failingD1 = Layer.sync(D1, () => {
  const run: D1Shape["run"] = () => Effect.fail(D1Error.atExecution(down))
  const batch: D1Shape["batch"] = () => Effect.fail(D1Error.atExecution(down))
  return D1.of({ run, batch })
})

/** The app with the real D1 import store on the database that is down; the rest of it on the test database. */
const App = testAppAround(ImportStoreD1.pipe(Layer.fresh, Layer.provide(Layer.merge(failingSql, failingD1))))

layer(App)("a catalog endpoint when the records cannot be reached", (it) => {
  it.effect(
    "the open imports' list answers the read's refusal, with nothing of the database's error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OpenImports, TestApiNeeds<"imports">> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const refused = yield* client.imports.open().pipe(as("mem_dana"), Effect.flip)
      expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
    })
  )
})
