/**
 * PostgreSQL connections and the two session mappings for the authentication trial.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"

import type { DatabaseService as DatabaseShape } from "@alchemy.run/better-auth/Database"
import { Database } from "@alchemy.run/better-auth/Database"
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import type { D1Database } from "@cloudflare/workers-types"
import type { DBAdapterInstance, DBTransactionAdapter } from "better-auth"
import { drizzle } from "drizzle-orm/node-postgres"
import { pgTable } from "drizzle-orm/pg-core"
import { Pool } from "pg"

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

/**
 * Browser sign-in and organization selection consult the existing D1 roster. Authentication writes and
 * native transactions stay on PostgreSQL. The directory uses its own PostgreSQL adapter.
 *
 * @category constructors
 */
export const trialBrowserDatabase =
  ({ pool, binding }: { readonly pool: Pool; readonly binding: D1Database }): DBAdapterInstance =>
  (options) => {
    const primary = drizzleAdapter(trialDatabase(pool), trialAdapterOptions)(options)
    const roster = drizzleAdapter(authDatabase(binding), authAdapterOptions)(options)
    const readRoster = (model: string) => model === "member" || model === "organization"
    const reads = (writer: DBTransactionAdapter): DBTransactionAdapter => ({
      ...writer,
      findOne: (query) => (readRoster(query.model) ? roster : writer).findOne(query),
      findMany: (query) => (readRoster(query.model) ? roster : writer).findMany(query),
      count: (query) => (readRoster(query.model) ? roster : writer).count(query)
    })
    return {
      ...primary,
      ...reads(primary),
      transaction: (run) => primary.transaction((transaction) => run(reads(transaction)))
    }
  }

/**
 * Alchemy's Better Auth database over a PostgreSQL adapter factory (native transactions or the trial's D1-roster
 * browser adapter). No migration is offered, so none can run.
 *
 * @category layers
 */
export const postgresDatabaseOver = (adapter: DBAdapterInstance): Layer.Layer<Database> =>
  Layer.sync(Database, () => {
    const provider: DatabaseShape["provider"] = "postgres"
    const runtime: DatabaseShape["runtime"] = Effect.succeed(adapter)
    return Database.of({ provider, runtime })
  })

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
  Layer.sync(Database, () => {
    const provider: DatabaseShape["provider"] = "postgres"
    const runtime: DatabaseShape["runtime"] = Effect.zipWith(input.connection, input.database, (pool, binding) =>
      trialBrowserDatabase({ pool, binding })
    )
    return Database.of({ provider, runtime })
  })
