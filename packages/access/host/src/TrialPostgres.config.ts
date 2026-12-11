/**
 * PostgreSQL connections and the two session mappings for the authentication trial.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"

import type { DatabaseService as DatabaseShape } from "@alchemy.run/better-auth/Database"
import { Database } from "@alchemy.run/better-auth/Database"
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import type { D1Database } from "@cloudflare/workers-types"
import type { DBAdapterInstance, DBTransactionAdapter, JoinOption } from "better-auth"
import { drizzle } from "drizzle-orm/node-postgres"
import { pgTable } from "drizzle-orm/pg-core"
import { Pool } from "pg"

import { hook } from "@beep/better-auth/Hooks"

import { authAdapterOptions, authDatabase } from "./AuthDatabase.config.ts"
import { directoryLink } from "./DirectoryHandoff.adapter.ts"
import * as schema from "./TrialSchema.config.ts"

/**
 * Opens a pool inside the current invocation. Hyperdrive owns the origin connections. The Effect scope returns
 * this invocation's sockets before a later invocation reads the binding.
 *
 * @category constructors
 */
export const trialConnection = (address: Effect.Effect<string>) =>
  Effect.acquireRelease(
    Effect.map(address, (connectionString) => new Pool({ connectionString, max: 4 })),
    (pool) => Effect.promise(() => pool.end())
  )

/**
 * The PostgreSQL database through which Better Auth performs native transactions.
 *
 * @category constructors
 */
export const trialDatabase = (pool: Pool) => drizzle({ client: pool, relations: schema.authRelations })

/**
 * Browser sessions, credentials and directory records on the trial database.
 *
 * @category constants
 */
export const trialAdapterOptions = {
  provider: "pg",
  transaction: true,
  camelCase: true,
  schema: { ...schema, directoryLink }
} as const

/**
 * Sessions the directory may end, mapped to an updatable view. The ordinary account-wide sign-out uses the
 * session table from the browser configuration.
 *
 * @category constants
 */
export const directoryAdapterOptions = {
  ...trialAdapterOptions,
  schema: { ...trialAdapterOptions.schema, session: pgTable("directorySession", schema.sessionColumns()) }
} as const

/**
 * The session view for the SCIM adapter. A directory can end sessions for a disabled user and organization pair.
 *
 * @category constants
 */
export const directorySessionView = `CREATE OR REPLACE VIEW "directorySession" AS SELECT s.* FROM session s
  WHERE EXISTS (SELECT 1 FROM "directoryLink" d WHERE d."userId"=s."userId"
    AND d."organizationId"=s."activeOrganizationId" AND NOT d.active)
  WITH LOCAL CHECK OPTION`

const joinEntry = (input: {
  readonly join: JoinOption | undefined
  readonly model: string
}): O.Option<JoinOption[string]> =>
  O.fromUndefinedOr(input.join).pipe(O.flatMap((entries) => R.get(entries, input.model)))

const hasJoin = (input: { readonly join: JoinOption | undefined; readonly model: string }): boolean =>
  joinEntry(input).pipe(O.exists((entry) => entry !== false))

const joinLimit = (input: { readonly join: JoinOption | undefined; readonly model: string }): O.Option<number> =>
  joinEntry(input).pipe(
    O.filter(P.isObject),
    O.flatMap((entry) => {
      const limit: unknown = entry["limit"]
      return typeof limit === "number" ? O.some(limit) : O.none()
    })
  )

const attachMembers = <T>(input: {
  readonly roster: DBTransactionAdapter
  readonly query: Parameters<DBTransactionAdapter["findOne"]>[0]
  readonly row: T
}): Effect.Effect<T> => {
  if (!P.isObject(input.row)) return Effect.succeed(input.row)
  const id: unknown = input.row["id"]
  if (typeof id !== "string") return Effect.succeed(input.row)
  const target = input.row
  return Effect.promise(() =>
    input.roster.findMany<Record<string, unknown>>({
      model: "member",
      where: [{ field: "organizationId", value: id }]
    })
  ).pipe(
    Effect.map((members) => {
      // Skip directory and removed rows (`userId IS NULL`): Better Auth expects every joined member to reference a user.
      const linked = A.filter(members, (member) => {
        const userId: unknown = member["userId"]
        return typeof userId === "string"
      })
      const limited = joinLimit({ join: input.query.join, model: "member" }).pipe(
        O.match({
          onNone: () => linked,
          onSome: (limit) => A.take(linked, limit)
        })
      )
      return Object.assign(target, { member: limited })
    })
  )
}

const hydrateOrganizationMembers = <T>(input: {
  readonly writer: DBTransactionAdapter
  readonly roster: DBTransactionAdapter
  readonly query: Parameters<DBTransactionAdapter["findOne"]>[0]
}): Effect.Effect<T | null> =>
  Effect.promise(() => input.writer.findOne<T>(input.query)).pipe(
    Effect.flatMap((row) =>
      P.isObject(row) ? attachMembers({ roster: input.roster, query: input.query, row }) : Effect.succeed(row)
    )
  )

const attachOrganizations = <T>(input: {
  readonly writer: DBTransactionAdapter
  readonly rows: Array<T>
}): Effect.Effect<Array<T>> => {
  const ids = A.dedupe(
    A.filterMap(input.rows, (row) => {
      if (!P.isObject(row)) return Result.failVoid
      const organizationId: unknown = row["organizationId"]
      return typeof organizationId === "string" ? Result.succeed(organizationId) : Result.failVoid
    })
  )
  if (A.isReadonlyArrayEmpty(ids)) return Effect.succeed(input.rows)
  return Effect.promise(() =>
    input.writer.findMany<Record<string, unknown>>({
      model: "organization",
      where: [{ field: "id", operator: "in", value: ids }]
    })
  ).pipe(
    Effect.map((organizations) => {
      const byId = R.fromEntries(
        A.filterMap(organizations, (org) => {
          const id: unknown = org["id"]
          return typeof id === "string" ? Result.succeed([id, org] as const) : Result.failVoid
        })
      )
      return A.map(input.rows, (row) => {
        if (!P.isObject(row)) return row
        const organizationId: unknown = row["organizationId"]
        if (typeof organizationId !== "string") return row
        return R.get(byId, organizationId).pipe(
          O.match({
            onNone: () => row,
            onSome: (organization) => Object.assign(row, { organization })
          })
        )
      })
    })
  )
}

const hydrateMemberOrganizations = <T>(input: {
  readonly writer: DBTransactionAdapter
  readonly roster: DBTransactionAdapter
  readonly query: Parameters<DBTransactionAdapter["findMany"]>[0]
}): Effect.Effect<Array<T>> =>
  Effect.promise(() => input.roster.findMany<T>(input.query)).pipe(
    Effect.flatMap((rows) => attachOrganizations({ writer: input.writer, rows }))
  )

/**
 * Browser sign-in consults the existing D1 member roster so SCIM tombstones and foreign keys stay anchored in D1.
 * Organization reads and writes, authentication writes, and native transactions run together on PostgreSQL so
 * `/organization/update` reads back immediately, and cross-store joins hydrate members or organizations across both.
 * The directory uses its own PostgreSQL adapter.
 *
 * @category constructors
 */
export const trialBrowserDatabase =
  ({ pool, binding }: { readonly pool: Pool; readonly binding: D1Database }): DBAdapterInstance =>
  (options) => {
    const primary = drizzleAdapter(trialDatabase(pool), trialAdapterOptions)(options)
    const roster = drizzleAdapter(authDatabase(binding), authAdapterOptions)(options)
    const readRoster = (model: string) => model === "member"
    const reads = (writer: DBTransactionAdapter): DBTransactionAdapter => ({
      ...writer,
      findOne: (query) => {
        if (readRoster(query.model)) return roster.findOne(query)
        if (query.model === "organization" && hasJoin({ join: query.join, model: "member" })) {
          return hook(hydrateOrganizationMembers({ writer, roster, query }))
        }
        return writer.findOne(query)
      },
      findMany: (query) => {
        if (query.model === "member" && hasJoin({ join: query.join, model: "organization" })) {
          return hook(hydrateMemberOrganizations({ writer, roster, query }))
        }
        return (readRoster(query.model) ? roster : writer).findMany(query)
      },
      count: (query) => (readRoster(query.model) ? roster : writer).count(query)
    })
    return {
      ...primary,
      ...reads(primary),
      transaction: (run) => primary.transaction((transaction) => run(reads(transaction)))
    }
  }

const postgresDatabase = (factory: DatabaseShape["runtime"]): Layer.Layer<Database> =>
  Layer.sync(Database, () => {
    const provider: DatabaseShape["provider"] = "postgres"
    const runtime: DatabaseShape["runtime"] = factory
    return Database.of({ provider, runtime })
  })

/**
 * Alchemy's Better Auth database over a PostgreSQL adapter factory (native transactions or the trial's D1-roster
 * browser adapter). No migration is offered, so none can run.
 *
 * @category layers
 */
export const postgresDatabaseOver = (adapter: DBAdapterInstance): Layer.Layer<Database> =>
  postgresDatabase(Effect.succeed(adapter))

/**
 * Alchemy's Better Auth database over the trial's PostgreSQL-and-D1 browser adapter built from `connection` and
 * `database`. No migration is offered, so none can run.
 *
 * @category layers
 */
export const trialBrowserDatabaseLayer = (input: {
  readonly connection: Effect.Effect<Pool, never, Scope.Scope>
  readonly database: Effect.Effect<D1Database>
}): Layer.Layer<Database> =>
  input.connection.pipe(
    Effect.zipWith(input.database, (pool, binding) => trialBrowserDatabase({ pool, binding })),
    postgresDatabase
  )
