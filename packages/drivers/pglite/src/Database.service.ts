/**
 * A worker holds the Web Lock until the last statement has finished and PGlite has closed.
 * A single scoped Effect client runs both the bundled migrations and every Drizzle transaction.
 *
 * @packageDocumentation
 */

import * as PgliteClient from "@effect/sql-pglite/PgliteClient"
import * as PgliteMigrator from "@effect/sql-pglite/PgliteMigrator"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"

import { PGlite } from "@electric-sql/pglite"
import * as Pg from "drizzle-orm/effect-pglite"

import { requestLock } from "@beep/browser/Locks"
import { browserLocks } from "@beep/browser/Window"

import { $I } from "./internal/identity.ts"

/**
 * A private browser database operation did not finish
 *
 * **Details**
 *
 * A refusal safe to pass to the page without disclosing SQL, bound values or file names. `Open` is a lock, a
 * permission or a file that did not open. `Newer` is a database holding every migration this build knows and more.
 * `Upgrade` is any other refusal before the service is ready. `Transaction` is a statement or a commit that failed.
 *
 * **Gotchas**
 *
 * Retrying does not help with `Newer`. Only a build that knows the later migrations opens the database.
 *
 * @see {@link DatabaseFailure.Encoded} for the shape copied between runtimes.
 * @category errors
 */
export class DatabaseFailure extends S.TaggedError<DatabaseFailure, { readonly brand: unique symbol }>(
  $I.id("DatabaseFailure")
)(
  "DatabaseFailure",
  {
    during: S.Literals(["Open", "Newer", "Upgrade", "Transaction"]).annotateKey({
      description: "The operation to retry, or Newer when a later version of the app saved the database"
    })
  },
  { description: "A private browser database operation did not finish" }
) {}
export declare namespace DatabaseFailure {
  /**
   * A refusal on the worker wire.
   *
   * @see {@link DatabaseFailure} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DatabaseFailure"
    readonly during: "Open" | "Newer" | "Upgrade" | "Transaction"
  }
}

/**
 * The only builders available inside a transaction. Neither the raw client nor a second transaction is exposed.
 *
 * @category models
 */
export interface Builders extends Pick<Pg.EffectPgDatabase, "select" | "insert" | "update" | "delete"> {}

/**
 * A scoped connection after all migrations have committed.
 *
 * @category services
 */
export interface DatabaseShape {
  /** The number of migrations applied on this open. */
  readonly applied: number
  /** A result is delivered only after commit. Any failure rolls back the whole callback. */
  readonly transaction: <T, E, Env>(
    run: (tx: Builders) => Effect.Effect<T, E, Env>
  ) => Effect.Effect<T, DatabaseFailure, Env>
}

const unavailable = () => DatabaseFailure.make({ during: "Open" })
const upgradeFailed = () => DatabaseFailure.make({ during: "Upgrade" })

// Acquire the lock first. Scope finalizers close the engine before the browser can admit its successor.
const own = (name: string) =>
  O.match(browserLocks(), {
    onNone: () => Effect.fail(unavailable()),
    onSome: (locks) =>
      requestLock({ locks, name, options: { mode: "exclusive" }, refused: unavailable }).pipe(
        Effect.flatMap((held) => (held ? Effect.void : Effect.fail(unavailable())))
      )
  })

const connection = ({
  dataDir,
  beforeOpen
}: {
  readonly dataDir: string
  readonly beforeOpen: Effect.Effect<void, DatabaseFailure>
}) =>
  Layer.unwrap(
    Effect.gen(function* () {
      if (Str.startsWith(dataDir, "idb://")) yield* own(dataDir)
      yield* beforeOpen
      const liveClient = yield* Effect.acquireRelease(
        Effect.tryPromise({ try: () => PGlite.create({ dataDir, relaxedDurability: false }), catch: unavailable }),
        (engine) => Effect.promise(() => engine.close())
      )
      return PgliteClient.layer({ liveClient }).pipe(
        Layer.catch(() =>
          Layer.effectContext<PgliteClient.PgliteClient | SqlClient.SqlClient, DatabaseFailure, never>(
            unavailable().pipe(Effect.fail)
          )
        )
      )
    })
  )

const migrate = (steps: ReadonlyArray<ReadonlyArray<string>>) =>
  PgliteMigrator.fromRecord(
    R.fromEntries(
      A.map(steps, (statements, index) => [
        `${index + 1}_workspace`,
        SqlClient.SqlClient.pipe(
          Effect.flatMap((sql) =>
            Effect.forEach(statements, (statement) => sql.unsafe(statement), { discard: true, concurrency: 1 })
          )
        )
      ])
    )
  )

// A new database has no table of versions until the migrator makes it.
const storedVersions = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const tables = yield* sql`SELECT 1 AS found WHERE to_regclass('effect_sql_migrations') IS NOT NULL`
  return A.isReadonlyArrayEmpty(tables)
    ? []
    : yield* sql`SELECT migration_id FROM effect_sql_migrations ORDER BY migration_id`
})

// The migrator looks only at the highest version, so a hole must be refused before it runs or it adds steps above it.
const admit = Effect.fn("Database.admit")(function* (
  known: number
): Effect.fn.Return<void, DatabaseFailure, SqlClient.SqlClient> {
  const versions = yield* storedVersions.pipe(Effect.catchCause(() => Effect.fail(upgradeFailed())))
  if (!A.every(versions, (row, index) => row.migration_id === index + 1)) return yield* upgradeFailed()
  if (versions.length > known) return yield* DatabaseFailure.make({ during: "Newer" })
})

/**
 * The worker's transaction service. Supply append-only migration steps bundled into the worker, never user input.
 *
 * @category services
 */
export class Database extends Context.Service<Database, DatabaseShape>()($I.id("Database")) {
  /** Open once per owner. IndexedDB locations wait for the previous worker to close before starting PGlite. */
  static readonly layer = ({
    dataDir,
    beforeOpen,
    migrations
  }: {
    readonly dataDir: string
    /** Recheck authorization after the wait for any prior owner, before opening a file. */
    readonly beforeOpen: Effect.Effect<void, DatabaseFailure>
    readonly migrations: ReadonlyArray<ReadonlyArray<string>>
  }): Layer.Layer<Database, DatabaseFailure> =>
    Layer.effect(
      Database,
      admit(migrations.length).pipe(
        Effect.andThen(
          Effect.gen(function* () {
            const changes = yield* PgliteMigrator.run({ loader: migrate(migrations) })
            const db = yield* Pg.makeWithDefaults({ jit: false, paramsInErrors: false })
            const applied: DatabaseShape["applied"] = changes.length
            const transaction: DatabaseShape["transaction"] = (run) =>
              db
                .transaction((tx) =>
                  run({
                    select: tx.select.bind(tx),
                    insert: tx.insert.bind(tx),
                    update: tx.update.bind(tx),
                    delete: tx.delete.bind(tx)
                  })
                )
                .pipe(Effect.mapError(() => DatabaseFailure.make({ during: "Transaction" })))
            return Database.of({ applied, transaction })
          }).pipe(Effect.catchCause(() => Effect.fail(upgradeFailed())))
        )
      )
    ).pipe(Layer.provide(connection({ dataDir, beforeOpen })))
}
