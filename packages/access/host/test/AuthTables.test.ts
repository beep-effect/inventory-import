/**
 * Access's table files, read without a database: Better Auth's own schema diff finds nothing to add or change
 * for this app's configuration over {@link authTables}, read as its Drizzle adapter reads them; each file holds
 * one table exported under its SQL name and reached by an exact key, as a host's entries are (PS-4), its
 * columns keyed by their stored names (TB-2, TB-5); and {@link misnamedChecks} verifies that every check name
 * matches the driver's report (TB-10).
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { IntrospectedTable } from "@better-auth/core/db/internal"
import { diffSchema, getExpectedSchema } from "@better-auth/core/db/internal"
import { memoryAdapter } from "better-auth/adapters/memory"
import { Table, getTableColumns, is } from "drizzle-orm"
import type { SQLiteTable } from "drizzle-orm/sqlite-core"
import { SQLiteTable as SQLiteTableClass, getTableConfig, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { misnamedChecks } from "@beep/d1/DrizzleCheck"

import { activity } from "@inventory/access-host/Activity.table"
import { authTables } from "@inventory/access-host/Auth.relations"
import { authOptions } from "@inventory/access-host/AuthOptions"

import { choices, secret } from "./support/authOptions.ts"

/** {@link authOptions} builds the app's Better Auth configuration from the same {@link choices} as `auth schema`. */
const options = authOptions({ ...choices, database: memoryAdapter({}), secret })

/**
 * A schema object read as Better Auth's Drizzle adapter reads it before its first query: each table by the key it is
 * exported under, each column by its property key, nullable unless NOT NULL, defaulted when it has a default.
 */
const introspected = (schema: Record<string, unknown>): ReadonlyArray<IntrospectedTable> =>
  A.filterMap(
    R.toEntries(schema),
    Filter.fromPredicateOption(([name, table]) =>
      is(table, Table)
        ? O.some({
            name,
            columns: R.collect(getTableColumns(table), (key, column) => ({
              name: key,
              nullable: !column.notNull,
              hasDefault: column.hasDefault || P.isNotUndefined(column.generated)
            }))
          })
        : O.none()
    )
  )

/** Better Auth's findings for `schema` under this app's configuration. */
const findings = (schema: Record<string, unknown>) => diffSchema(getExpectedSchema(options), [...introspected(schema)])

describe("Better Auth's schema diff over our tables", () => {
  it("finds nothing to add or change", () => {
    expect(findings(authTables)).toEqual([])
  })

  it("expects exactly the eight tables Better Auth declares before the operator activity", () => {
    expect(A.sort(R.keys(getExpectedSchema(options)), Str.Order)).toEqual(
      A.sort(
        A.filter(R.keys(authTables), (name) => name !== "operatorActivity"),
        Str.Order
      )
    )
  })

  it("names a missing table, a missing column and a required column it never writes", () => {
    const { member: _member, ...withoutMember } = authTables
    expect(findings(withoutMember)).toEqual([{ kind: "missing-table", table: "member" }])
    const shortRateLimit = sqliteTable("rateLimit", {
      id: text("id").primaryKey(),
      key: text("key").notNull().unique(),
      count: integer("count").notNull()
    })
    expect(findings({ ...authTables, rateLimit: shortRateLimit })).toEqual([
      { kind: "missing-column", table: "rateLimit", column: "lastRequest" }
    ])
    const requiredExtra = sqliteTable("rateLimit", {
      id: text("id").primaryKey(),
      key: text("key").notNull().unique(),
      count: integer("count").notNull(),
      lastRequest: integer("lastRequest").notNull(),
      window: integer("window").notNull()
    })
    expect(findings({ ...authTables, rateLimit: requiredExtra })).toEqual([
      { kind: "unexpected-required-column", table: "rateLimit", column: "window" }
    ])
  })
})

/** Every table of access-host, read from its `*.table.ts` files: the file's name and what it exports. */
const tableFiles = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const folder = new URL("../src/", import.meta.url)
  const listed = yield* fs.readDirectory(folder.pathname)
  const names = A.filter(listed, Str.endsWith(".table.ts"))
  return yield* Effect.forEach(
    A.sort(names, Str.Order),
    (file) =>
      Effect.map(
        Effect.promise(() => import(new URL(file, folder).href)),
        (exported: Record<string, unknown>) => ({ file, exported })
      ),
    { concurrency: 1 }
  )
})

layer(NodeFileSystem.layer)("each table file", (it) => {
  it.effect(
    "holds one table, exported under its SQL name, in a file named for it in PascalCase",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
      const files = yield* tableFiles
      expect(A.map(files, ({ file }) => file)).toEqual([
        "AccessProjectionMarker.table.ts",
        "Account.table.ts",
        "Activity.table.ts",
        "Apikey.table.ts",
        "DemoInvitation.table.ts",
        "DemoReturn.table.ts",
        "DeviceCode.table.ts",
        "Invitation.table.ts",
        "Jwks.table.ts",
        "Member.table.ts",
        "OauthAccessToken.table.ts",
        "OauthClient.table.ts",
        "OauthClientAssertion.table.ts",
        "OauthClientResource.table.ts",
        "OauthConsent.table.ts",
        "OauthRefreshToken.table.ts",
        "OauthResource.table.ts",
        "OperatorActivity.table.ts",
        "Organization.table.ts",
        "OrganizationDeparture.table.ts",
        "OrganizationRecord.table.ts",
        "OrganizationRole.table.ts",
        "OrganizationWriter.table.ts",
        "Passkey.table.ts",
        "RateLimit.table.ts",
        "Session.table.ts",
        "Subscription.table.ts",
        "Team.table.ts",
        "TeamMember.table.ts",
        "User.table.ts",
        "Verification.table.ts"
      ])
      A.forEach(files, ({ file, exported }) => {
        const sqlName = Str.uncapitalize(Str.takeLeft(file, file.length - ".table.ts".length))
        expect(R.keys(exported)).toEqual([sqlName])
        expect(
          A.filterMap(
            R.toEntries(exported),
            Filter.fromPredicateOption(([key, value]) =>
              is(value, SQLiteTableClass) ? O.some([key, getTableConfig(value).name]) : O.none()
            )
          )
        ).toEqual([[sqlName, sqlName]])
      })
    })
  )

  it.effect(
    "is reached by an exact key of the host's package.json, never a pattern key",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem
    > {
      const fs = yield* FileSystem.FileSystem
      const text = yield* fs.readFileString(new URL("../package.json", import.meta.url).pathname)
      const manifest = yield* S.decodeEffect(
        // The part of a package.json read here: its entries, each a path or closed.
        S.fromJsonString(S.Struct({ exports: S.Record(S.String, S.NullOr(S.String)) }))
      )(text)
      const files = yield* tableFiles
      A.forEach(files, ({ file }) => {
        const name = Str.takeLeft(file, file.length - ".ts".length)
        expect(manifest.exports[`./${name}`]).toBe(`./src/${file}`)
      })
      expect(A.filter(R.keys(manifest.exports), Str.includes("*"))).toEqual([])
    })
  )

  it("keys every column by its stored name", () => {
    A.forEach([...R.values(authTables), activity], (table: SQLiteTable) => {
      A.forEach(R.toEntries(getTableColumns(table)), ([key, column]) => expect(column.name).toBe(key))
    })
  })

  it("names every check as the driver reads a refused one back", () => {
    A.forEach([...R.values(authTables), activity], (table: SQLiteTable) => expect(misnamedChecks(table)).toEqual([]))
    const encoded = (table: SQLiteTable) => {
      const { name, columns } = getTableConfig(table)
      return A.map(columns, (column) => `${name}_${column.name}_encoded`)
    }
    const named = (table: SQLiteTable) => A.map(getTableConfig(table).checks, (check) => check.name)
    expect(named(activity)).toEqual([...encoded(activity), "activity_reference_trace"])
    A.forEach(R.values(authTables), (table: SQLiteTable) => expect(named(table)).toEqual(encoded(table)))
  })
})
