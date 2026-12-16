/**
 * Allocate a socket-only PostgreSQL cluster and stop it after its clients have disconnected.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Latch from "effect/Latch"
import * as SecureRandom from "effect/crypto/SecureRandom"

import EmbeddedPostgres from "embedded-postgres"
import { Pool } from "pg"

import { CommandFailed } from "../../Cli.errors.ts"

/** A real PostgreSQL cluster listening only on a socket in a private temporary directory for schema checks and integration tests. */
export const temporaryPostgres = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs
    .makeTempDirectoryScoped({ prefix: "inventory-scim-" })
    .pipe(
      Effect.mapError(() => CommandFailed.make({ message: "Could not create the temporary PostgreSQL directory." }))
    )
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
    catch: () => CommandFailed.make({ message: "Could not initialize the temporary PostgreSQL cluster." })
  })
  yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () => cluster.start(),
      catch: () => CommandFailed.make({ message: "Could not start the temporary PostgreSQL cluster." })
    }),
    () => Effect.promise(() => cluster.stop())
  )
  // pg-pool can resolve end() before its idle clients have closed their sockets.
  // Wait for each client's end event before the cluster's finalizer stops PostgreSQL.
  const clientClosures: Array<Latch.Latch> = []
  return yield* Effect.acquireRelease(
    Effect.sync(() => {
      const pool = new Pool({ host: directory, port: 5432, database: "postgres", user: "trial", password })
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
