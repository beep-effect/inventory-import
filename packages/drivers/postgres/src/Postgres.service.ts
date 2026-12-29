/**
 * PostgreSQL for a Node process: a pool, its migrations and one way to run a transaction.
 *
 * **Details**
 *
 * Migrations are a list of statement lists, and a step's position is its version. Append a step; never change one that
 * a database may hold. Each caller names its own ledger, so two sets of tables in one database are upgraded apart.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type { QueryEffectHKTBase } from "drizzle-orm/effect-core"
import { EffectDrizzleQueryError, EffectLogger } from "drizzle-orm/effect-core"
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres/session"
import type { PgEffectDatabase } from "drizzle-orm/pg-core/effect"
import { Pool } from "pg"

import { PostgresFailure } from "./Postgres.errors.ts"
import { $I } from "./internal/identity.ts"
import { inTransaction, lease } from "./internal/lease.ts"
import { buildersOn } from "./internal/session.ts"
import { upgrade } from "./internal/upgrade.ts"

/**
 * What a query built here fails with, and that it asks for no service.
 *
 * @category models
 */
export interface PostgresQueryHKT extends QueryEffectHKTBase {
  readonly error: EffectDrizzleQueryError
  readonly context: never
}

/**
 * The builders a transaction runs its queries with. Neither the client nor a second transaction is offered.
 *
 * @category models
 */
export interface Builders extends Pick<
  PgEffectDatabase<PostgresQueryHKT, NodePgQueryResultHKT>,
  "select" | "insert" | "update" | "delete"
> {}

/**
 * Where the tables are, and what they must be.
 *
 * @category models
 */
export interface PostgresOptions {
  /** The connection string, with its password. */
  readonly url: Redacted.Redacted<string>
  /** The table that records which steps this database holds. */
  readonly ledger: string
  /** Append-only steps bundled with the program, never user input. */
  readonly migrations: ReadonlyArray<ReadonlyArray<string>>
}

/**
 * A database whose migrations have all been committed.
 *
 * @category services
 */
export interface PostgresShape {
  /** How many steps this start applied. */
  readonly applied: number
  /**
   * Runs every query of `run` in one READ COMMITTED transaction on one connection.
   *
   * **Details**
   *
   * A result is delivered only after the commit. A failure of `run` rolls everything back and is passed on; a query
   * that failed is a `PostgresFailure`.
   */
  readonly transaction: <T, F, Env>(
    run: (tx: Builders) => Effect.Effect<T, F, Env>
  ) => Effect.Effect<T, Exclude<F, EffectDrizzleQueryError> | PostgresFailure, Env>
}

/** How long a start or a transaction waits for a connection before it reports the storage as lost. */
const connectionTimeoutMillis = 10_000

const ignored = () => {}

// `pg` reports a lost server as an `error` event, on the client and for an idle one on the pool as well. Node ends the
// process when nobody listens. The query that was running fails by itself.
const connections = (url: Redacted.Redacted<string>) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      new Pool({ connectionString: Redacted.value(url), connectionTimeoutMillis, keepAlive: true })
        .on("error", ignored)
        .on("connect", (client) => {
          client.on("error", ignored)
        })
    ),
    (pool) => Effect.promise(() => pool.end())
  )

const isQueryError = S.is(EffectDrizzleQueryError)

/** Whether the program failed by its own choice. A query's error carries the values it was sent, and stays here. */
const isOwnFailure = <F>(error: F): error is Exclude<F, EffectDrizzleQueryError> => !isQueryError(error)

/** One way to run a transaction on a pool. */
const transactionsOn = ({
  pool,
  logger
}: {
  readonly pool: Pool
  readonly logger: Context.Service.Shape<typeof EffectLogger>
}): PostgresShape["transaction"] => {
  const transaction: PostgresShape["transaction"] = (run) =>
    lease(pool).pipe(
      Effect.flatMap((held) => {
        const db = buildersOn({ client: held.client, logger })
        const tx: Builders = {
          select: db.select.bind(db),
          insert: db.insert.bind(db),
          update: db.update.bind(db),
          delete: db.delete.bind(db)
        }
        return inTransaction({ held, run: Effect.suspend(() => run(tx)) })
      }),
      Effect.scoped,
      Effect.mapError((error) => (isOwnFailure(error) ? error : PostgresFailure.make({ during: "Transaction" })))
    )
  return transaction
}

/**
 * Transactions on a PostgreSQL database that holds the caller's tables.
 *
 * @category services
 */
export class Postgres extends Context.Service<Postgres, PostgresShape>()($I.id("Postgres")) {
  /** Opens the pool, applies the missing migrations in one transaction, and closes the pool with the scope. */
  static readonly layer = ({ url, ledger, migrations }: PostgresOptions): Layer.Layer<Postgres, PostgresFailure> =>
    Layer.effect(
      Postgres,
      Effect.gen(function* () {
        const logger = yield* EffectLogger
        const pool = yield* connections(url)
        const applied: PostgresShape["applied"] = yield* lease(pool).pipe(
          Effect.flatMap((held) => inTransaction({ held, run: upgrade({ client: held.client, ledger, migrations }) })),
          Effect.scoped
        )
        const transaction: PostgresShape["transaction"] = transactionsOn({ pool, logger })
        return Postgres.of({ applied, transaction })
      })
    ).pipe(Layer.provide(EffectLogger.Default))

  /**
   * Opens the pool on a database that another program upgrades, and closes it with the scope. It creates nothing, so a
   * role that may only read is enough. The first transaction makes the first connection.
   */
  static readonly existing = (url: PostgresOptions["url"]): Layer.Layer<Postgres> =>
    Layer.effect(
      Postgres,
      Effect.gen(function* () {
        const logger = yield* EffectLogger
        const pool = yield* connections(url)
        const applied: PostgresShape["applied"] = 0
        const transaction: PostgresShape["transaction"] = transactionsOn({ pool, logger })
        return Postgres.of({ applied, transaction })
      })
    ).pipe(Layer.provide(EffectLogger.Default))
}
