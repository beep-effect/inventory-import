/**
 * Allocate a socket-only PostgreSQL cluster and stop it after its clients have disconnected.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Latch from "effect/Latch"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import EmbeddedPostgres from "embedded-postgres"
import { Client, Pool, escapeIdentifier } from "pg"

import { $I } from "./internal/identity.ts"

/**
 * The temporary PostgreSQL cluster did not start
 *
 * @see {@link TemporaryPostgresFailure.Encoded} for the shape copied between runtimes.
 * @category errors
 */
export class TemporaryPostgresFailure extends S.TaggedError<
  TemporaryPostgresFailure,
  { readonly brand: unique symbol }
>($I.id("TemporaryPostgresFailure"))(
  "TemporaryPostgresFailure",
  { message: S.NonEmptyString.annotateKey({ description: "Which step failed, for the person at the terminal" }) },
  { description: "The temporary PostgreSQL cluster did not start" }
) {}

export declare namespace TemporaryPostgresFailure {
  /**
   * The failure as another runtime reads it.
   *
   * @see {@link TemporaryPostgresFailure} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TemporaryPostgresFailure"
    readonly message: string
  }
}

const refused = (message: string) => () => TemporaryPostgresFailure.make({ message })

/**
 * A real PostgreSQL cluster listening only on a socket in a private temporary directory, stopped and deleted with the
 * scope.
 *
 * **Details**
 *
 * `url` is the connection string of a database of that cluster. `fresh` creates an empty database and answers its
 * connection string, so that many tests can share one cluster. The directory is made where `TMPDIR` says, which is
 * memory where that is `/tmp`.
 *
 * @category resources
 */
export const temporaryCluster = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs
    .makeTempDirectoryScoped({ prefix: "inventory-postgres-" })
    .pipe(Effect.mapError(refused("Could not create the temporary PostgreSQL directory.")))
  const password = SecureRandom.uuidV4Unsafe()
  const cluster = new EmbeddedPostgres({
    databaseDir: directory + "/data",
    user: "trial",
    password,
    postgresFlags: ["-h", "", "-k", directory],
    initdbFlags: ["--locale=C", "--encoding=UTF8"],
    autoRehydrateSymlinks: true,
    onLog: () => {},
    onError: () => {}
  })
  yield* Effect.tryPromise({
    try: () => cluster.initialise(),
    catch: refused("Could not initialize the temporary PostgreSQL cluster.")
  })
  yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () => cluster.start(),
      catch: refused("Could not start the temporary PostgreSQL cluster.")
    }),
    () => Effect.promise(() => cluster.stop())
  )
  const url = (database: string) =>
    Redacted.make(`postgres://trial:${password}@/${database}?host=${encodeURIComponent(directory)}&port=5432`)
  const fresh = Effect.gen(function* () {
    const name = SecureRandom.uuidV4Unsafe()
    const admin = yield* Effect.acquireRelease(
      Effect.sync(() => new Client({ connectionString: Redacted.value(url("postgres")) })),
      (client) => Effect.promise(() => client.end())
    )
    const failed = refused("Could not create a database in the temporary PostgreSQL cluster.")
    yield* Effect.tryPromise({ try: () => admin.connect(), catch: failed })
    yield* Effect.tryPromise({
      try: () => admin.query(`CREATE DATABASE ${escapeIdentifier(name)}`),
      catch: failed
    })
    return url(name)
  }).pipe(Effect.scoped)
  return { url, fresh }
})

/**
 * A pool on a fresh cluster's own database, for schema checks and integration tests.
 *
 * @category resources
 */
export const temporaryPostgres = Effect.gen(function* () {
  const { url } = yield* temporaryCluster
  // pg-pool can resolve end() before its idle clients have closed their sockets.
  // Wait for each client's end event before the cluster's finalizer stops PostgreSQL.
  const clientClosures: Array<Latch.Latch> = []
  return yield* Effect.acquireRelease(
    Effect.sync(() => {
      const pool = new Pool({ connectionString: Redacted.value(url("postgres")) })
      pool.on("connect", (client) => {
        const closed = Latch.makeUnsafe(false)
        clientClosures.push(closed)
        client.once("end", () => closed.openUnsafe())
      })
      return pool
    }),
    (pool) =>
      Effect.promise(() => pool.end()).pipe(
        Effect.andThen(() =>
          Effect.forEach(clientClosures, (closed) => closed.await, { concurrency: 1, discard: true })
        )
      )
  )
})
