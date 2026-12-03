/**
 * A fresh D1 database for tests: local workerd through wrangler's platform proxy, in memory, nothing persisted, with
 * every migration applied in name order and then the seeds. Only tests import this subpath; the Worker never does.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as SqlClient from "effect/sql/SqlClient"
import * as Statement from "effect/sql/Statement"

import type { D1Database } from "@cloudflare/workers-types"
import { getPlatformProxy, unstable_splitSqlQuery } from "wrangler"

import { D1Error } from "./D1.errors.ts"
import { D1, D1Binding } from "./D1.service.ts"
import { Drizzle } from "./Drizzle.service.ts"
import { $D1Id } from "./internal/identity.ts"

const $I = $D1Id.create("D1Test")

const emptySeeds = Effect.sync(A.empty<URL>)

/**
 * What a test database is built from: a folder of migrations, applied in name order, and seed files applied after
 * them, each in order. The folder is read as Alchemy reads it: one migration a folder (drizzle-kit's
 * `<14 digits>_<name>/migration.sql`) when it holds one such folder, and otherwise one migration a `.sql` file.
 *
 * @category schemas
 */
export class D1TestOptions extends S.Opaque<D1TestOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    migrations: S.URL.pipe(
      S.annotateKey({
        description: "A folder of migrations, applied in name order: <14 digits>_<name>/migration.sql, or .sql files"
      })
    ),
    seeds: S.Array(S.URL.pipe(S.annotateKey({ description: "One .sql file applied after the migrations" }))).pipe(
      S.annotateKey({ description: "Seed files, applied in order after the migrations" }),
      S.withConstructorDefault(emptySeeds),
      S.withDecodingDefaultTypeKey(emptySeeds)
    )
  }).pipe($I.annoteSchema("D1TestOptions", { description: "The migrations and seeds a test database is built from" }))
) {}

/**
 * `D1TestOptions` as it is given.
 *
 * @category schemas
 */
export declare namespace D1TestOptions {
  export interface Encoded {
    readonly migrations: URL
    readonly seeds?: ReadonlyArray<URL>
  }
}

/** drizzle-kit's folder for one migration: the fourteen digits of its time, then its name (`20261118191225_0001_init`). */
const migrationFolder = /^\d{14}_.+/

/**
 * The migration files of a folder, in the order they are applied. Its `<14 digits>_<name>/migration.sql` folders when
 * it has one, and then its stray `.sql` files are not migrations; otherwise its `.sql` files. The same rule as
 * Alchemy's (`detectLayout` in `@alchemy.run/sql`), so a test database is built from what a deploy applies.
 */
const migrationFiles = Effect.fnUntraced(function* (
  directory: string
): Effect.fn.Return<ReadonlyArray<string>, D1Error, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const listed = yield* fs.readDirectory(directory).pipe(Effect.mapError(D1Error.atExecution))
  const names = A.sort(listed, Order.String)
  const folders = yield* Effect.filter(
    A.filter(names, (name) => migrationFolder.test(name)),
    (name) => fs.exists(path.join(directory, name, "migration.sql")).pipe(Effect.mapError(D1Error.atExecution))
  )
  return A.isReadonlyArrayNonEmpty(folders)
    ? A.map(folders, (name) => path.join(directory, name, "migration.sql"))
    : A.map(A.filter(names, Str.endsWith(".sql")), (name) => path.join(directory, name))
})

/** The wrangler configuration the proxy reads: one D1 binding, nothing else. */
const wranglerConfig = new URL("../wrangler.d1-test.jsonc", import.meta.url)

/**
 * One turn of Node's event loop, on Node's own clock whatever clock the test holds: the timers that came due while the
 * loop was held run before what follows.
 */
const oneTurn = Effect.suspend(() => Clock.Clock.defaultValue().sleep(Duration.millis(1)))

/** Miniflare's own `keepAliveTimeout` for its sockets to workerd: an idle one is let go after a second. */
const socketKept = 1_000

/**
 * A statement that comes a second or more after the one before it first lets Node's event loop take one turn.
 *
 * Miniflare sends each statement to workerd over a kept socket and lets an idle one go after `socketKept`, by a timer,
 * before workerd closes it at its own limit. Workerd closes an idle socket after 15 s. A test whose code holds the
 * event loop that long (the review of a file of 50,000 rows, on a loaded runner) keeps the timer from running, so the
 * next statement goes out on a socket workerd has closed: "fetch failed", "SocketError: other side closed". Measured on
 * this database: with the loop held 13, 14 and 14.5 s the next statement was answered; held 15 and 16 s it failed;
 * held 16, 20 and 25 s with one turn first, every statement reconnected. The turn is given only after a second
 * without one, so the statements of a batch, which follow each other at once, add nothing. Better Auth's statements go
 * through the raw binding and are not covered; none of them follows a long hold.
 */
const turnAfterIdle = (): Statement.Transformer => {
  const last = MutableRef.make(performance.now())
  return (statement) =>
    Effect.suspend(() => {
      const now = performance.now()
      const idle = now - MutableRef.get(last)
      MutableRef.set(last, now)
      return idle < socketKept ? Effect.succeed(statement) : Effect.as(oneTurn, statement)
    })
}

/** Runs one fixture file as a batch. Migration paths are already resolved by the directory traversal. */
const runSqlFile = Effect.fnUntraced(function* ({
  db,
  file
}: {
  readonly db: D1Database
  readonly file: URL | string
}): Effect.fn.Return<void, D1Error, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const filename = P.isString(file) ? file : yield* path.fromFileUrl(file).pipe(Effect.mapError(D1Error.atExecution))
  const text = yield* fs.readFileString(filename).pipe(Effect.mapError(D1Error.atExecution))
  const statements = yield* Effect.try({
    try: () => {
      const queries = Str.isEmpty(text) ? [] : unstable_splitSqlQuery(text)
      return A.map(queries, (sql) => db.prepare(sql))
    },
    catch: D1Error.atExecution
  })
  if (A.isReadonlyArrayNonEmpty(statements)) {
    yield* Effect.tryPromise({
      try: () => db.batch(statements),
      catch: D1Error.atExecution
    })
  }
})

/**
 * Builds and seeds test databases.
 *
 * @category layers
 */
export class D1Test {
  private constructor() {}

  /** A layer that runs one SQL file against the test database's binding, statement by statement, as one batch. */
  static readonly seed = (file: URL): Layer.Layer<never, D1Error, D1Binding> =>
    Layer.effectDiscard(
      Effect.gen(function* () {
        const db = yield* D1Binding
        yield* runSqlFile({ db, file })
      }).pipe(Effect.withSpan("D1Test.seed"))
    ).pipe(Layer.provide([NodeFileSystem.layer, NodePath.layer]))

  /**
   * A fresh in-memory D1 with every migration and seed applied: `D1`, `D1Client`, `SqlClient`, `D1Binding`, and
   * `Drizzle` over the same client.
   */
  static readonly layer = (
    options: D1TestOptions
  ): Layer.Layer<D1 | D1Client.D1Client | SqlClient.SqlClient | D1Binding | Drizzle, D1Error> => {
    const binding = Layer.effect(
      D1Binding,
      Effect.gen(function* () {
        const path = yield* Path.Path
        const configPath = yield* path.fromFileUrl(wranglerConfig).pipe(Effect.mapError(D1Error.atExecution))
        const proxy = yield* Effect.acquireRelease(
          Effect.tryPromise({
            try: () => getPlatformProxy<{ readonly DB: D1Database }>({ configPath, persist: false }),
            catch: D1Error.atExecution
          }),
          (open) =>
            Effect.tryPromise({
              try: () => open.dispose(),
              catch: (cause) => new Cause.UnknownError(cause, "Failed to dispose the D1 test proxy")
            }).pipe(
              // A finalizer cannot fail, and the tests it ends have run: a proxy left open is only a process to stop.
              Effect.ignore({ log: "Warn", message: "The D1 test proxy could not be disposed" })
            )
        )
        const db = proxy.env.DB
        const directory = yield* path.fromFileUrl(options.migrations).pipe(Effect.mapError(D1Error.atExecution))
        const migrations = yield* migrationFiles(directory)
        yield* Effect.forEach([...migrations, ...options.seeds], (file) => runSqlFile({ db, file }), {
          concurrency: 1,
          discard: true
        })
        return db
      })
    ).pipe(Layer.provide([NodeFileSystem.layer, NodePath.layer]))
    return Drizzle.layer.pipe(
      Layer.provideMerge(Layer.unwrap(Effect.map(D1Binding, (db) => D1.layer({ db })))),
      Layer.provide(binding),
      Layer.merge(Layer.succeed(Statement.CurrentTransformer, turnAfterIdle()))
    )
  }
}
