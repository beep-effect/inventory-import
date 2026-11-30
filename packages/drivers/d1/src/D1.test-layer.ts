/**
 * A fresh database for tests, with every migration applied in file-name order and then the seeds. Use local workerd
 * for the D1 binding or in-process SQLite to exercise store SQL without workerd. Only tests import this subpath.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Semaphore from "effect/Semaphore"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Reactivity from "effect/reactivity/Reactivity"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlConnection from "effect/sql/SqlConnection"
import * as SqlError from "effect/sql/SqlError"
import * as Statement from "effect/sql/Statement"

import type { D1Database } from "@cloudflare/workers-types"
import { getPlatformProxy, unstable_splitSqlQuery } from "wrangler"

import { D1Error } from "./D1.errors.ts"
import type { Answers, D1Shape, Pending } from "./D1.service.ts"
import { D1, D1Binding } from "./D1.service.ts"
import { $D1Id } from "./internal/identity.ts"

const $I = $D1Id.create("D1Test")

const emptySeeds = Effect.sync(A.empty<URL>)

/**
 * What a test database is built from: a folder of migrations, applied in file-name order, and seed files applied after
 * them, each in order.
 *
 * @category schemas
 */
export class D1TestOptions extends S.Opaque<D1TestOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    migrations: S.URL.pipe(S.annotateKey({ description: "A folder of .sql files, applied in file-name order" })),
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

/** The wrangler configuration the proxy reads: one D1 binding, nothing else. */
const wranglerConfig = new URL("../wrangler.d1-test.jsonc", import.meta.url)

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

const sqliteError = (cause: unknown) => SqlError.SqlError.make({ reason: SqlError.UnknownError.make({ cause }) })

const sqliteConnection = (db: DatabaseSync): SqlConnection.Connection => {
  const execute: SqlConnection.Connection["execute"] = (sql, params, transformRows) =>
    Effect.forEach(
      params,
      (value) => {
        if (
          value === null ||
          P.isString(value) ||
          P.isNumber(value) ||
          P.isBigInt(value) ||
          value instanceof Uint8Array
        ) {
          return Effect.succeed(value)
        }
        return Effect.fail(sqliteError({ message: "Unsupported SQLite parameter", value }))
      },
      { concurrency: 1 }
    ).pipe(
      Effect.flatMap((bound) =>
        Effect.try({
          try: () => {
            const rows = db.prepare(sql).all(...bound)
            return transformRows === undefined ? rows : transformRows(rows)
          },
          catch: sqliteError
        })
      )
    )
  const executeRaw: SqlConnection.Connection["executeRaw"] = (sql, params) => execute(sql, params, undefined)
  const executeStream: SqlConnection.Connection["executeStream"] = (sql, params, transformRows) =>
    Stream.fromEffect(execute(sql, params, transformRows)).pipe(Stream.flatMap(Stream.fromIterable))
  const executeValues: SqlConnection.Connection["executeValues"] = () =>
    Effect.fail(sqliteError("The SQLite store fixture expects rows by column name"))
  const executeValuesUnprepared = executeValues
  const executeUnprepared = execute
  return { execute, executeRaw, executeStream, executeValues, executeValuesUnprepared, executeUnprepared }
}

/** Reuses the adapters' encoded statements and decoders, with SQLite's transaction in place of D1's batch. */
const sqliteStore = (sql: SqlClient.SqlClient): D1Shape => {
  function batch<const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
    queries: Queries
  ): Effect.Effect<Answers<Queries>, Effect.Error<Queries[number]> | D1Error, Effect.Services<Queries[number]>>
  function batch<E, R>(
    queries: ReadonlyArray<Pending<unknown, E, R>>
  ): Effect.Effect<ReadonlyArray<unknown>, E | D1Error, R> {
    return Effect.all(queries, { concurrency: 1 }).pipe(
      Effect.flatMap((built) =>
        Effect.forEach(built, ({ statement }) => statement, { concurrency: 1 }).pipe(
          sql.withTransaction,
          Effect.mapError(D1Error.atExecution),
          Effect.flatMap((rows) =>
            Effect.forEach(
              A.zip(built, rows),
              ([query, result], index) => query.decode(result).pipe(Effect.mapError(D1Error.during("decode", index))),
              { concurrency: 1 }
            )
          )
        )
      )
    )
  }
  const run: D1Shape["run"] = (query) => Effect.map(batch([query] as const), ([result]) => result)
  return { run, batch }
}

const sqliteContext = Effect.fnUntraced(function* (
  options: D1TestOptions
): Effect.fn.Return<
  Context.Context<D1 | SqlClient.SqlClient>,
  D1Error,
  FileSystem.FileSystem | Path.Path | Reactivity.Reactivity | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folder = yield* path.fromFileUrl(options.migrations).pipe(Effect.mapError(D1Error.atExecution))
  const names = yield* fs.readDirectory(folder).pipe(Effect.mapError(D1Error.atExecution))
  const migrations = A.map(A.sort(A.filter(names, Str.endsWith(".sql")), Order.String), (name) =>
    path.join(folder, name)
  )
  const seeds = yield* Effect.forEach(
    options.seeds,
    (url) => path.fromFileUrl(url).pipe(Effect.mapError(D1Error.atExecution)),
    { concurrency: 1 }
  )
  const db = yield* Effect.acquireRelease(
    Effect.try({ try: () => new DatabaseSync(":memory:"), catch: D1Error.atExecution }),
    (db) => Effect.sync(() => db.close())
  )
  yield* Effect.forEach(
    [...migrations, ...seeds],
    (file) =>
      fs.readFileString(file).pipe(
        Effect.mapError(D1Error.atExecution),
        Effect.flatMap((text) => Effect.try({ try: () => db.exec(text), catch: D1Error.atExecution }))
      ),
    { concurrency: 1, discard: true }
  )
  const semaphore = yield* Semaphore.make(1)
  const sql = yield* SqlClient.make({
    ...SqlClient.makeSqliteAcquirers({
      connection: Effect.succeed(sqliteConnection(db)),
      semaphore,
      isTransaction: () => db.isTransaction
    }),
    compiler: Statement.makeCompilerSqlite(),
    driver: "sqlite",
    spanAttributes: []
  })
  return Context.make(SqlClient.SqlClient, sql).pipe(Context.add(D1, D1.of(sqliteStore(sql))))
})

/**
 * Builds and seeds test databases.
 *
 * @category layers
 */
export class D1Test {
  private constructor() {}

  /** In-process SQLite for store tests that exercise SQL without starting a local Worker. */
  static readonly sqliteLayer = (options: D1TestOptions): Layer.Layer<D1 | SqlClient.SqlClient, D1Error> =>
    Layer.effectContext(sqliteContext(options)).pipe(
      Layer.provide([NodeFileSystem.layer, NodePath.layer, Reactivity.layer])
    )

  /** A layer that runs one SQL file against the test database's binding, statement by statement, as one batch. */
  static readonly seed = (file: URL): Layer.Layer<never, D1Error, D1Binding> =>
    Layer.effectDiscard(
      Effect.gen(function* () {
        const db = yield* D1Binding
        yield* runSqlFile({ db, file })
      }).pipe(Effect.withSpan("D1Test.seed"))
    ).pipe(Layer.provide([NodeFileSystem.layer, NodePath.layer]))

  /** A fresh in-memory D1 with every migration and seed applied: `D1`, `D1Client`, `SqlClient` and `D1Binding`. */
  static readonly layer = (
    options: D1TestOptions
  ): Layer.Layer<D1 | D1Client.D1Client | SqlClient.SqlClient | D1Binding, D1Error> => {
    const binding = Layer.effect(
      D1Binding,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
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
            }).pipe(Effect.orDie)
        )
        const db = proxy.env.DB
        const directory = yield* path.fromFileUrl(options.migrations).pipe(Effect.mapError(D1Error.atExecution))
        const names = yield* fs.readDirectory(directory).pipe(Effect.mapError(D1Error.atExecution))
        const migrations = A.map(A.sort(A.filter(names, Str.endsWith(".sql")), Order.String), (name) =>
          path.join(directory, name)
        )
        yield* Effect.forEach([...migrations, ...options.seeds], (file) => runSqlFile({ db, file }), {
          concurrency: 1,
          discard: true
        })
        return db
      })
    ).pipe(Layer.provide([NodeFileSystem.layer, NodePath.layer]))
    return Layer.unwrap(Effect.map(D1Binding, (db) => D1.layer({ db }))).pipe(Layer.provide(binding))
  }
}
