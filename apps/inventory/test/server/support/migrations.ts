/**
 * The app's migrations on a fresh local D1 in workerd, applied with Alchemy's own code and ledger as a deploy and
 * `bun run dev` apply them, so a test can stop before one, store rows as they were then, and go on.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as Scope from "effect/Scope"

import type { D1QueryResult } from "@alchemy.run/cloudflare/D1/ApplyMigrations"
import { makeD1MigrationExecutor } from "@alchemy.run/cloudflare/D1/ApplyMigrations"
import type { SqlExecutor } from "@alchemy.run/sql/Migrations"
import { ALCHEMY_DEFAULT_TABLE, applyMigrations } from "@alchemy.run/sql/Migrations"
import type { D1Database } from "@cloudflare/workers-types"
import { unstable_splitSqlQuery } from "wrangler"

import { D1Binding } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

/**
 * The app's migrations folder.
 *
 * @category constants
 */
export const migrations = new URL("../../../migrations/", import.meta.url)

/** The D1 query surface Alchemy's executor takes, over the test database's binding: each statement in one batch. */
const rawOn = (db: D1Database) =>
  Effect.fnUntraced(function* (sql: string): Effect.fn.Return<D1QueryResult, D1Error> {
    const statements = yield* Effect.try({ try: () => unstable_splitSqlQuery(sql), catch: D1Error.atExecution })
    if (!A.isReadonlyArrayNonEmpty(statements)) return { result: [] }
    const results = yield* Effect.tryPromise({
      try: () => db.batch(A.map(statements, (statement) => db.prepare(statement))),
      catch: D1Error.atExecution
    })
    return { result: A.map(results, (each) => ({ results: each.results, success: each.success, meta: each.meta })) }
  })

/**
 * A fresh database with no migration, and Alchemy's D1 executor on it.
 *
 * @category constructors
 */
export const freshExecutor = Effect.fnUntraced(function* (): Effect.fn.Return<
  SqlExecutor,
  never,
  Scope.Scope | FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const empty = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-migrations-none-" }).pipe(Effect.orDie)
  const context = yield* Layer.build(
    D1Test.layer(D1TestOptions.make({ migrations: new URL(`file://${empty}/`) }))
  ).pipe(Effect.orDie)
  const raw = rawOn(Context.get(context, D1Binding))
  return makeD1MigrationExecutor(raw)
})

/**
 * A folder holding only the migrations named, each a copy of the app's, for the test's scope.
 *
 * @category constructors
 */
export const foldersOnly = Effect.fnUntraced(function* (
  names: ReadonlyArray<string>
): Effect.fn.Return<string, never, Scope.Scope | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const source = yield* path.fromFileUrl(migrations).pipe(Effect.orDie)
  const only = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-migrations-only-" }).pipe(Effect.orDie)
  for (const name of names) {
    const target = path.join(only, name)
    yield* fs.makeDirectory(target).pipe(Effect.orDie)
    yield* fs.copyFile(path.join(source, name, "migration.sql"), path.join(target, "migration.sql")).pipe(Effect.orDie)
  }
  return only
})

/**
 * Migrates the database from `dir` with Alchemy's code, on its own ledger.
 *
 * @category programs
 */
export const appliedFrom = (input: { readonly executor: SqlExecutor; readonly dir: string }) =>
  applyMigrations({ resolved: { dir: input.dir, table: ALCHEMY_DEFAULT_TABLE }, executor: input.executor }).pipe(
    Effect.orDie
  )
