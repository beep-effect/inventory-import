/**
 * PostgreSQL connections for the authentication trial. {@link trialAdapterOptions} maps browser sessions and
 * {@link directoryAdapterOptions} maps the sessions a directory may end.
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
import { heldDirectoryChange } from "./HeldDirectoryChanges.adapter.ts"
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
 * The PostgreSQL database through which Better Auth performs native transactions. It uses the pool opened by
 * {@link trialConnection} and the relations in {@link schema.authRelations}.
 *
 * @category constructors
 */
export const trialDatabase = (pool: Pool) => drizzle({ client: pool, relations: schema.authRelations })

/**
 * Browser sessions and credentials on {@link trialDatabase}, alongside the directory records in
 * {@link directoryLink} and {@link heldDirectoryChange}.
 *
 * @category constants
 */
export const trialAdapterOptions = {
  provider: "pg",
  transaction: true,
  camelCase: true,
  schema: { ...schema, directoryLink, heldDirectoryChange }
} as const

/**
 * Sessions the directory may end, mapped to the updatable view defined by {@link directorySessionView}. The
 * ordinary account-wide sign-out uses the session table from {@link trialAdapterOptions}.
 *
 * @category constants
 */
export const directoryAdapterOptions = {
  ...trialAdapterOptions,
  schema: { ...trialAdapterOptions.schema, session: pgTable("directorySession", schema.sessionColumns()) }
} as const

/**
 * {@link directoryAdapterOptions} maps this view to `session` for the SCIM adapter, {@link trialDirectoryDatabase}. A
 * directory can end sessions for a user and organization pair whose {@link directoryLink} row is inactive.
 *
 * @category constants
 */
export const directorySessionView = `CREATE OR REPLACE VIEW "directorySession" AS SELECT s.* FROM session s
  WHERE EXISTS (SELECT 1 FROM "directoryLink" d WHERE d."userId"=s."userId"
    AND d."organizationId"=s."activeOrganizationId" AND NOT d.active)
  WITH LOCAL CHECK OPTION`

/**
 * The SCIM adapter configured by {@link directoryAdapterOptions} can reconcile directory resources. Session
 * removal belongs to the membership decision.
 *
 * @category constructors
 */
export const trialDirectoryDatabase =
  (pool: Pool): DBAdapterInstance =>
  (options) => {
    const primary = drizzleAdapter(trialDatabase(pool), directoryAdapterOptions)(options)
    const held = (driver: DBTransactionAdapter): DBTransactionAdapter => ({
      ...driver,
      // Better Auth awaits each method, so a session it may not remove answers at once, as having removed none.
      delete: (query) => (query.model === "session" ? Effect.runPromise(Effect.void) : driver.delete(query)),
      deleteMany: (query) =>
        query.model === "session" ? Effect.runPromise(Effect.succeed(0)) : driver.deleteMany(query)
    })
    return {
      ...primary,
      ...held(primary),
      transaction: (run) => primary.transaction((transaction) => run(held(transaction)))
    }
  }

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

const hydrateOrganizationMembers = <T>(input: {
  readonly writer: DBTransactionAdapter
  readonly roster: DBTransactionAdapter
  readonly query: Parameters<DBTransactionAdapter["findOne"]>[0]
}): Effect.Effect<T | null> =>
  Effect.promise(() => input.writer.findOne<T>(input.query)).pipe(
    Effect.tap((row) => {
      if (!P.isObject(row)) return Effect.void
      const id: unknown = row["id"]
      if (typeof id !== "string") return Effect.void
      const target = row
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
          Object.assign(target, { member: limited })
        })
      )
    })
  )

const stripCrossStoreJoins = (join: JoinOption | undefined): O.Option<JoinOption> =>
  O.fromUndefinedOr(join).pipe(
    O.map(R.filter((_, key) => key !== "organization" && key !== "user")),
    O.filter((entries) => !R.isEmptyRecord(entries))
  )

const withStrippedJoins = <Q extends { readonly join?: JoinOption | undefined }>(
  query: Q
): Omit<Q, "join"> & { readonly join?: JoinOption | undefined } => {
  const { join, ...rest } = query
  return { ...rest, ...R.getSomes({ join: stripCrossStoreJoins(join) }) }
}

const hydrateRowsByKey = <T>(input: {
  readonly writer: DBTransactionAdapter
  readonly rows: ReadonlyArray<T>
  readonly foreignKey: string
  readonly targetModel: string
  readonly targetField: string
}): Effect.Effect<void> => {
  const ids = A.dedupe(
    A.filterMap(input.rows, (row) => {
      if (!P.isObject(row)) return Result.failVoid
      const key: unknown = row[input.foreignKey]
      return typeof key === "string" ? Result.succeed(key) : Result.failVoid
    })
  )
  if (A.isReadonlyArrayEmpty(ids)) return Effect.void
  return Effect.promise(() =>
    input.writer.findMany<Record<string, unknown>>({
      model: input.targetModel,
      where: [{ field: "id", operator: "in", value: ids }]
    })
  ).pipe(
    Effect.map((targets) => {
      const byId = R.fromEntries(
        A.filterMap(targets, (target) => {
          const id: unknown = target["id"]
          return typeof id === "string" ? Result.succeed([id, target] as const) : Result.failVoid
        })
      )
      A.forEach(input.rows, (row) => {
        if (!P.isObject(row)) return
        const key: unknown = row[input.foreignKey]
        if (typeof key !== "string") return
        const found = R.get(byId, key)
        if (O.isSome(found)) R.assignProperty(row, input.targetField, found.value)
      })
    })
  )
}

const memberJoinTargets = [
  { model: "organization", foreignKey: "organizationId" },
  { model: "user", foreignKey: "userId" }
] as const

const hydrateMemberJoins = <T>(input: {
  readonly writer: DBTransactionAdapter
  readonly rows: ReadonlyArray<T>
  readonly join: JoinOption | undefined
}): Effect.Effect<void> =>
  Effect.forEach(
    memberJoinTargets,
    ({ model, foreignKey }) =>
      hasJoin({ join: input.join, model })
        ? hydrateRowsByKey({
            writer: input.writer,
            rows: input.rows,
            foreignKey,
            targetModel: model,
            targetField: model
          })
        : Effect.void,
    { concurrency: 1, discard: true }
  )

const findMemberOne = <T>(input: {
  readonly writer: DBTransactionAdapter
  readonly roster: DBTransactionAdapter
  readonly query: Parameters<DBTransactionAdapter["findOne"]>[0]
}): Effect.Effect<T | null> =>
  Effect.promise(() => input.roster.findOne<T>(withStrippedJoins(input.query))).pipe(
    Effect.tap((row) =>
      P.isObject(row) ? hydrateMemberJoins({ writer: input.writer, rows: [row], join: input.query.join }) : Effect.void
    )
  )

const findMemberMany = <T>(input: {
  readonly writer: DBTransactionAdapter
  readonly roster: DBTransactionAdapter
  readonly query: Parameters<DBTransactionAdapter["findMany"]>[0]
}): Effect.Effect<Array<T>> =>
  Effect.promise(() => input.roster.findMany<T>(withStrippedJoins(input.query))).pipe(
    Effect.tap((rows) => hydrateMemberJoins({ writer: input.writer, rows, join: input.query.join }))
  )

/**
 * Browser sign-in keeps both reads and writes of `member` on the D1 member roster through
 * {@link authDatabase} with {@link authAdapterOptions}. SCIM tombstones, People additions and role updates,
 * and D1 composite foreign keys share one authority. Organization reads and writes, user and session
 * writes, teams, API keys, and native transactions run on PostgreSQL through {@link trialDatabase}
 * with {@link trialAdapterOptions}. Cross-store joins hydrate `member` onto organizations as well as
 * `organization` and `user` onto members across both stores. The directory uses its own PostgreSQL adapter,
 * {@link trialDirectoryDatabase}.
 *
 * @category constructors
 */
export const trialBrowserDatabase =
  ({ pool, binding }: { readonly pool: Pool; readonly binding: D1Database }): DBAdapterInstance =>
  (options) => {
    const primary = drizzleAdapter(trialDatabase(pool), trialAdapterOptions)(options)
    const roster = drizzleAdapter(authDatabase(binding), authAdapterOptions)(options)
    const isRoster = (model: string) => model === "member"
    const storeFor = (input: { readonly writer: DBTransactionAdapter; readonly model: string }): DBTransactionAdapter =>
      isRoster(input.model) ? roster : input.writer
    const routed = (writer: DBTransactionAdapter): DBTransactionAdapter => ({
      ...writer,
      findOne: (query) => {
        if (isRoster(query.model)) return hook(findMemberOne({ writer, roster, query }))
        if (query.model === "organization" && hasJoin({ join: query.join, model: "member" })) {
          return hook(hydrateOrganizationMembers({ writer, roster, query }))
        }
        return writer.findOne(query)
      },
      findMany: (query) => {
        if (isRoster(query.model)) return hook(findMemberMany({ writer, roster, query }))
        return writer.findMany(query)
      },
      count: (query) => storeFor({ writer, model: query.model }).count(query),
      create: (query) => storeFor({ writer, model: query.model }).create(query),
      update: (query) => storeFor({ writer, model: query.model }).update(query),
      updateMany: (query) => storeFor({ writer, model: query.model }).updateMany(query),
      delete: (query) => storeFor({ writer, model: query.model }).delete(query),
      deleteMany: (query) => storeFor({ writer, model: query.model }).deleteMany(query),
      consumeOne: (query) => storeFor({ writer, model: query.model }).consumeOne(query),
      incrementOne: (query) => storeFor({ writer, model: query.model }).incrementOne(query)
    })
    return {
      ...primary,
      ...routed(primary),
      transaction: (run) => primary.transaction((transaction) => run(routed(transaction)))
    }
  }

const postgresDatabase = (factory: DatabaseShape["runtime"]): Layer.Layer<Database> =>
  Layer.sync(Database, () => {
    const provider: DatabaseShape["provider"] = "postgres"
    const runtime: DatabaseShape["runtime"] = factory
    return Database.of({ provider, runtime })
  })

/**
 * Alchemy's Better Auth `Database` over a PostgreSQL adapter factory such as
 * {@link trialDirectoryDatabase} for SCIM or {@link trialBrowserDatabase} for browser sessions with a D1 roster.
 * No migration is offered, so none can run.
 *
 * @category layers
 */
export const postgresDatabaseOver = (adapter: DBAdapterInstance): Layer.Layer<Database> =>
  postgresDatabase(Effect.succeed(adapter))

/**
 * Alchemy's Better Auth database over the trial's PostgreSQL-and-D1 browser adapter
 * ({@link trialBrowserDatabase}) built from the `connection` supplied by {@link trialConnection} and `database`.
 * No migration is offered, so none can run.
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
