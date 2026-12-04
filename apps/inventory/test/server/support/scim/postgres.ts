import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as SecureRandom from "effect/crypto/SecureRandom"

import EmbeddedPostgres from "embedded-postgres"
import { Pool } from "pg"

/** A real PostgreSQL cluster listening only on a socket in this test's private temporary directory. */
export const trialPostgres = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-scim-" }).pipe(Effect.orDie)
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
  yield* Effect.promise(() => cluster.initialise())
  yield* Effect.acquireRelease(
    Effect.promise(() => cluster.start()),
    () => Effect.promise(() => cluster.stop())
  )
  return yield* Effect.acquireRelease(
    Effect.sync(() => new Pool({ host: directory, port: 5432, database: "postgres", user: "trial", password })),
    (pool) => Effect.promise(() => pool.end())
  )
})
