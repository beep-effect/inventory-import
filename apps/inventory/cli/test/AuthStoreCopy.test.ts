/**
 * The pure rules of the staging authentication store's copy: which columns travel, what a D1 value becomes for
 * PostgreSQL, and when two readbacks differ.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Digest from "effect/crypto/Digest"
import * as TestConsole from "effect/testing/TestConsole"

import { CommandFailed } from "../src/Cli.errors.ts"
import type { StoredRow } from "../src/commands/Auth/AuthStoreCopy.rules.ts"
import {
  copyColumns,
  postgresRow,
  readbackDifferences,
  readbackLines
} from "../src/commands/Auth/AuthStoreCopy.rules.ts"
import type { TableReadback } from "../src/commands/Auth/AuthStoreCopy.schema.ts"
import { AuthStoreTable, PostgresColumn } from "../src/commands/Auth/AuthStoreCopy.schema.ts"
import { copyStore, readbackOf } from "../src/commands/Auth/AuthStoreCopy.task.ts"
import type { AuthStoresShape } from "../src/commands/Auth/AuthStores.service.ts"
import { AuthStores } from "../src/commands/Auth/AuthStores.service.ts"

const column = ([name, kind, required = false]: readonly [string, PostgresColumn["kind"], boolean?]) =>
  PostgresColumn.make({ name, kind, required })

const memberColumns = [
  column(["id", "text", true]),
  column(["organizationId", "text", true]),
  column(["userId", "text"]),
  column(["role", "text", true]),
  column(["createdAt", "timestamp", true])
]

describe("copyColumns", () => {
  it("drops member.removedAt on purpose and copies the columns both stores hold", () => {
    const planned = copyColumns({
      table: "member",
      d1: ["id", "organizationId", "userId", "role", "createdAt", "removedAt", "name"],
      postgres: [...memberColumns, column(["name", "text"])]
    })
    expect(
      Result.map(
        planned,
        A.map(({ name }) => name)
      )
    ).toEqual(Result.succeed(["id", "organizationId", "userId", "role", "createdAt", "name"]))
  })

  it("excludes member.removedAt even when PostgreSQL also declares the nullable column, and refuses if required", () => {
    const planned = copyColumns({
      table: "member",
      d1: ["id", "organizationId", "userId", "role", "createdAt", "removedAt", "name"],
      postgres: [...memberColumns, column(["name", "text"]), column(["removedAt", "text"])]
    })
    expect(
      Result.map(
        planned,
        A.map(({ name }) => name)
      )
    ).toEqual(Result.succeed(["id", "organizationId", "userId", "role", "createdAt", "name"]))
    expect(
      copyColumns({
        table: "member",
        d1: ["id", "organizationId", "userId", "role", "createdAt", "removedAt"],
        postgres: [...memberColumns, column(["removedAt", "text", true])]
      })
    ).toEqual(Result.fail("member: PostgreSQL requires removedAt and D1 holds no such column. Nothing was copied."))
  })

  it("refuses a D1 column PostgreSQL has no column for", () => {
    expect(copyColumns({ table: "user", d1: ["id", "nickname"], postgres: [column(["id", "text", true])] })).toEqual(
      Result.fail("user: D1 holds nickname and PostgreSQL has no column for it. Nothing was copied.")
    )
  })

  it("refuses when PostgreSQL requires a column D1 does not hold, and accepts one with a default", () => {
    expect(
      copyColumns({
        table: "user",
        d1: ["id"],
        postgres: [column(["id", "text", true]), column(["twoFactorEnabled", "bool"]), column(["name", "text", true])]
      })
    ).toEqual(Result.fail("user: PostgreSQL requires name and D1 holds no such column. Nothing was copied."))
  })

  it("names every table and its identity columns once", () => {
    expect(R.keys(AuthStoreTable.identity)).toEqual([...AuthStoreTable.inCopyOrder])
  })
})

describe("postgresRow", () => {
  const columns = [
    column(["id", "text", true]),
    column(["disabled", "bool"]),
    column(["redirectUris", "jsonb", true]),
    column(["metadata", "jsonb"]),
    column(["createdAt", "timestamp"]),
    column(["pollingInterval", "int4"])
  ]

  it("reads SQLite's numbers as booleans, JSON text as canonical JSON text and keeps SQL NULL distinct from JSON null", () => {
    expect(
      postgresRow({
        table: "oauthClient",
        columns,
        row: {
          id: "cli_1",
          disabled: 0,
          redirectUris: '["https://app.example/callback"]',
          metadata: null,
          createdAt: "2026-11-13T00:00:00.000Z",
          pollingInterval: null
        }
      })
    ).toEqual(
      Result.succeed({
        id: "cli_1",
        disabled: false,
        redirectUris: '["https://app.example/callback"]',
        metadata: null,
        createdAt: "2026-11-13T00:00:00.000Z",
        pollingInterval: null
      })
    )
    expect(
      postgresRow({
        table: "oauthClient",
        columns,
        row: {
          id: "cli_null_json",
          disabled: 1,
          redirectUris: '["https://app.example/callback"]',
          metadata: "null",
          createdAt: null,
          pollingInterval: null
        }
      })
    ).toEqual(
      Result.succeed({
        id: "cli_null_json",
        disabled: true,
        redirectUris: '["https://app.example/callback"]',
        metadata: "null",
        createdAt: null,
        pollingInterval: null
      })
    )
    expect(
      postgresRow({
        table: "oauthClient",
        columns,
        row: {
          id: "cli_str",
          disabled: 0,
          redirectUris: '["https://app.example/callback"]',
          metadata: '"123"',
          createdAt: null,
          pollingInterval: null
        }
      })
    ).toEqual(
      Result.succeed({
        id: "cli_str",
        disabled: false,
        redirectUris: '["https://app.example/callback"]',
        metadata: '"123"',
        createdAt: null,
        pollingInterval: null
      })
    )
  })

  it.effect(
    "refuses a value that does not read as its type, naming the column and the row but never the value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StoredRow> {
      const refused = postgresRow({
        table: "oauthClient",
        columns,
        row: { id: "cli_2", disabled: 2, redirectUris: "secret-not-json", createdAt: null, pollingInterval: 5 }
      })
      const message = yield* refused.pipe(Effect.fromResult, Effect.flip)
      expect(message).toMatch(/^oauthClient\.(disabled|redirectUris) of row cli_2 does not read as (bool|jsonb)/)
      expect(message).not.toContain("secret-not-json")
    })
  )
})

/** Readbacks of every table but one, all empty. */
const blankBut = (kept: AuthStoreTable) =>
  Effect.forEach(
    A.filter(AuthStoreTable.inCopyOrder, (table) => table !== kept),
    (table) => readbackOf({ table, columns: [], rows: [] }),
    { concurrency: 1 }
  )

layer(Digest.layerWebCrypto)("readbacks", (it) => {
  const sessionColumns = [
    column(["id", "text", true]),
    column(["userId", "text", true]),
    column(["activeOrganizationId", "text"]),
    column(["token", "text", true]),
    column(["expiresAt", "timestamp", true])
  ]
  const d1Session = {
    id: "ses_1",
    userId: "usr_dana",
    activeOrganizationId: null,
    token: "tok-private",
    expiresAt: "2026-12-01T10:00:00.000Z",
    ipAddress: "203.0.113.9"
  }
  // PostgreSQL's readback spells a moment with to_char; SQLite holds what Better Auth wrote.
  const postgresSession = { ...d1Session, expiresAt: "2026-12-01T10:00:00.000Z" }
  const metadataColumns = [column(["id", "text", true]), column(["metadata", "jsonb"])]

  it.effect(
    "agrees across the two stores' spellings of the same values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const d1 = yield* readbackOf({ table: "session", columns: sessionColumns, rows: [d1Session] })
      const postgres = yield* readbackOf({ table: "session", columns: sessionColumns, rows: [postgresSession] })
      expect(d1.ids).toEqual(["ses_1 usr_dana -"])
      expect(d1.content).toEqual(postgres.content)
      const jsonD1 = yield* readbackOf({
        table: "oauthClient",
        columns: metadataColumns,
        rows: [{ id: "cli_1", metadata: '{"b":1,"a":[true]}' }]
      })
      const jsonPostgres = yield* readbackOf({
        table: "oauthClient",
        columns: metadataColumns,
        rows: [{ id: "cli_1", metadata: '{"a": [true], "b": 1}' }]
      })
      expect(jsonD1.content).toEqual(jsonPostgres.content)
      const sqlNull = yield* readbackOf({
        table: "oauthClient",
        columns: metadataColumns,
        rows: [{ id: "cli_1", metadata: null }]
      })
      const jsonNull = yield* readbackOf({
        table: "oauthClient",
        columns: metadataColumns,
        rows: [{ id: "cli_1", metadata: "null" }]
      })
      expect(sqlNull.content).not.toEqual(jsonNull.content)
      const jsonString = yield* readbackOf({
        table: "oauthClient",
        columns: metadataColumns,
        rows: [{ id: "cli_1", metadata: '"123"' }]
      })
      const jsonNumber = yield* readbackOf({
        table: "oauthClient",
        columns: metadataColumns,
        rows: [{ id: "cli_1", metadata: "123" }]
      })
      expect(jsonString.content).not.toEqual(jsonNumber.content)
    })
  )

  it.effect(
    "names a missing row, a moved row and a changed value, and prints no token, address or email",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const of = (rows: ReadonlyArray<Record<string, unknown>>) =>
        readbackOf({ table: "session", columns: sessionColumns, rows })
      const d1 = yield* of([d1Session])
      const empty = yield* of([])
      const moved = yield* of([{ ...postgresSession, userId: "usr_marcus" }])
      const changed = yield* of([{ ...postgresSession, token: "tok-other" }])
      const blank = yield* blankBut("session")
      const differences = (postgres: TableReadback) =>
        readbackDifferences({ d1: [d1, ...blank], postgres: [postgres, ...blank] })
      expect(differences(d1)).toEqual([])
      expect(differences(empty)).toEqual(["session: D1 holds 1 rows, PostgreSQL 0."])
      expect(differences(moved)).toEqual(["session: the identifiers differ, 1 only in D1 and 1 only in PostgreSQL."])
      expect(differences(changed)).toEqual(["session: the same rows hold different values."])
      const printed = A.join(readbackLines({ store: "D1", tables: [d1] }), "\n")
      expect(printed).toContain("D1 session id ses_1 usr_dana -")
      expect(printed).not.toMatch(/tok-|203\.0\.113|@/)
    })
  )

  it.effect(
    "compares a transient table's identifiers but not its values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const columns = [column(["id", "text", true]), column(["count", "int4", true])]
      const before = yield* readbackOf({ table: "rateLimit", columns, rows: [{ id: "rl_1", count: 1 }] })
      const after = yield* readbackOf({ table: "rateLimit", columns, rows: [{ id: "rl_1", count: 7 }] })
      const blank = yield* blankBut("rateLimit")
      expect(readbackDifferences({ d1: [before, ...blank], postgres: [after, ...blank] })).toEqual([])
    })
  )
})

layer(Layer.mergeAll(TestConsole.layer, Digest.layerWebCrypto))("copyStore", (it) => {
  it.effect(
    "tells the operator the copy committed and to retry readback when post-copy verification fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const idOnly = [column(["id", "text", true])]
      const failingStores: AuthStoresShape = {
        d1Columns: () => Effect.succeed(["id"]),
        d1Rows: () => Effect.succeed([]),
        postgresColumns: () => Effect.succeed(idOnly),
        postgresRows: () => Effect.fail(CommandFailed.make({ message: "PostgreSQL could not read user." })),
        copy: () => Effect.void
      }
      const failure = yield* copyStore.pipe(Effect.provideService(AuthStores, failingStores), Effect.flip, Effect.orDie)
      expect(failure).toBeInstanceOf(CommandFailed)
      expect(failure.message).toContain("The copy committed to PostgreSQL, but post-copy verification failed")
      expect(failure.message).toContain("bun run beep app auth store readback")
      expect(failure.message).toContain("rather than rerunning `copy`")
    })
  )
})
