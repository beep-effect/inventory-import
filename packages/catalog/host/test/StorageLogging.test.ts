/**
 * The catalog's storage refusal logs a driver tag and operation even when a D1 cause carries bound text.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SqlClient from "effect/sql/SqlClient"

import { vi } from "vitest"

import { D1, NoRows } from "@beep/d1/D1"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import { storageRefused } from "../src/internal/storage.ts"

describe("storage failure logging", () => {
  it.effect(
    "logs a failed D1 write without its bound values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const marker = "d1-bound-value@example.test"
      const lines: Array<string> = []
      const logging = Logger.layer([
        Logger.map(Logger.formatJson, (line) => {
          lines.push(line)
        })
      ])
      const bind = vi.fn()
      const prepared = { bind, first: vi.fn(), run: vi.fn(), all: vi.fn(), raw: vi.fn() }
      bind.mockReturnValue(prepared)
      const db = {
        prepare: vi.fn().mockReturnValue(prepared),
        batch: vi.fn().mockRejectedValue(new TypeError(`Write rejected for ${marker}`)),
        exec: vi.fn(),
        withSession: vi.fn(),
        dump: vi.fn()
      }
      const context = yield* D1.layer({ db }).pipe(Layer.merge(logging), Layer.build)
      const exit = yield* Effect.gen(function* () {
        const d1 = yield* D1
        const sql = yield* SqlClient.SqlClient
        const insert = D1.statement({
          Request: S.NonEmptyString,
          Result: NoRows,
          execute: (value) => sql`INSERT INTO fixture (value) VALUES (${value})`
        })
        return yield* d1.batch([insert(marker)]).pipe(storageRefused({ step: "Catalog.writeFixture", during: "Write" }))
      }).pipe(Effect.provideContext(context), Effect.exit)
      expect(bind).toHaveBeenCalledWith(marker)
      expect(db.batch).toHaveBeenCalledOnce()
      assertExitFailure(exit, Cause.fail(StorageUnavailable.make({ during: "Write" })))
      expect(lines).toHaveLength(1)
      const log = A.join(lines, "\n")
      expect(log).toContain("The records could not be reached")
      expect(log).toContain('"error.type":"D1Error"')
      expect(log).toContain('"app.storage.during":"Write"')
      expect(log).not.toContain(marker)
    })
  )
})
