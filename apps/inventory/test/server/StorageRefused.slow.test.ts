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
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { vi } from "vitest"

import { D1 } from "@beep/d1/D1"

import type { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, testAppAround } from "./support/app.ts"

/** What the database says when it is down: never on the wire, only in the log. */
const down = new Error("D1_ERROR: the database is unavailable")

/** Every answer of the database when it is down. */
const refused = vi.fn(() => Promise.reject(down))

/** A prepared statement that binds its values and then fails, whichever way it is run. */
const downStatement = { bind: vi.fn(), first: refused, run: refused, all: refused, raw: refused }
downStatement.bind.mockReturnValue(downStatement)

/**
 * A D1 binding that cannot be reached: every statement and every batch fails. `D1.layer` builds `D1`, `SqlClient` and
 * `D1Client` on it, so a raw statement, a batch and a Drizzle read all meet the same failure.
 */
const downDatabase = {
  prepare: vi.fn(() => downStatement),
  batch: refused,
  exec: refused,
  withSession: vi.fn(),
  dump: refused
}

/** The app with the real D1 import store on the database that is down; the rest of it on the test database. */
const App = testAppAround(ImportStoreD1.pipe(Layer.fresh, Layer.provide(D1.layer({ db: downDatabase }))))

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
