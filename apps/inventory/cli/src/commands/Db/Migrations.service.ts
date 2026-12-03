/**
 * Generation, read-only drift checking and Studio on the app's local database.
 *
 * @packageDocumentation
 */

import { pathToFileURL } from "node:url"
import { isDeepStrictEqual } from "node:util"

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import { is } from "drizzle-orm"
import { SQLiteTable } from "drizzle-orm/sqlite-core"

import { declaredShape } from "@beep/d1/DrizzleShape"

import { tableSources } from "../../../../drizzle.config.ts"
import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"

const Snapshot = S.fromJsonString(
  S.Struct({
    dialect: S.Literal("sqlite"),
    version: S.Literal("7"),
    id: S.String.check(S.isUUID()),
    prevIds: S.Array(S.String.check(S.isUUID())),
    renames: S.Array(S.String),
    ddl: S.Array(S.JsonObject)
  })
)
const fail = (message: string) => CommandFailed.make({ message })
const failed = (action: string) => (cause: unknown) => fail(`${action}: ${Formatter.format(cause)}`)

/** The database development operations. */
interface MigrationsShape {
  readonly generate: (request: {
    readonly name: string
    readonly custom: boolean
  }) => Effect.Effect<string, CommandFailed>
  readonly check: Effect.Effect<string, CommandFailed>
  readonly studio: (target: "dev" | "vite") => Effect.Effect<void, CommandFailed>
}

const accounted = [
  "itemSearch",
  "itemSearch_data",
  "itemSearch_idx",
  "itemSearch_content",
  "itemSearch_docsize",
  "itemSearch_config",
  "modelCall",
  "d1_migrations",
  "__alchemy_migrations",
  "__drizzle_migrations"
]

const make = Effect.gen(function* () {
  const app = yield* App
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const tables = Effect.gen(function* () {
    const files = yield* fs
      .glob(tableSources, { root: app.file("../..") })
      .pipe(Effect.mapError(failed("Read the configured table files")))
    const modules = yield* Effect.forEach(
      files,
      (file) =>
        Effect.tryPromise({
          try: () => import(pathToFileURL(app.file("../..", file)).href),
          catch: failed(`Read ${file}`)
        }),
      { concurrency: 1 }
    )
    return R.fromEntries(A.flatMap(modules, (mod: Readonly<Record<string, unknown>>) => R.toEntries(mod)))
  })

  const generate: MigrationsShape["generate"] = Effect.fn("Migrations.generate")(function* ({
    name,
    custom
  }): Effect.fn.Return<string, CommandFailed> {
    if (!/^[a-z0-9]+(?:_[a-z0-9]+)*$/u.test(name))
      return yield* fail("Give --name a migration name in lower snake_case, such as add_item_index.")
    const kit = yield* Effect.tryPromise({ try: () => import("drizzle-kit/cli"), catch: failed("Load drizzle-kit") })
    const result = yield* Effect.tryPromise({
      try: () => kit.generate({ config: app.file("drizzle.config.ts"), name, custom }),
      catch: failed("Generate the migration")
    })
    if (S.is(S.Struct({ status: S.Literal("no_changes") }))(result)) return "The tables match the migration snapshot."
    if ("migration_path" in result) return `Review the migration at ${result.migration_path}.`
    return yield* fail(`Review the schema changes before generating a migration: ${Formatter.format(result)}`)
  })

  const check = Effect.gen(function* () {
    const imports = yield* tables
    const kit = yield* Effect.tryPromise({
      try: () => import("drizzle-kit/payload/sqlite"),
      catch: failed("Load drizzle-kit")
    })
    const current = yield* Effect.tryPromise({
      try: () => kit.generateDrizzleJson(imports),
      catch: failed("Read the declared tables")
    })
    const folders = yield* fs.readDirectory(app.file("migrations"))
    const last = A.last(
      A.sort(
        A.filter(folders, (name) => /^\d{14}_/.test(name)),
        Str.Order
      )
    )
    if (O.isNone(last)) return yield* fail("Add a migration folder containing the baseline snapshot.")
    const snapshot = yield* fs.readFileString(app.file("migrations", last.value, "snapshot.json"))
    const stored = yield* S.decodeEffect(Snapshot)(snapshot)
    const key = (e: Readonly<Record<string, unknown>>) => Formatter.format([e.table ?? e.name, e.entityType, e.name])
    const previous = MutableHashMap.fromIterable(A.map(stored.ddl, (e) => [key(e), e] as const))
    if (MutableHashMap.size(previous) !== stored.ddl.length)
      return yield* fail(
        "The migration snapshot repeats a schema entry. Review its DDL before generating another migration."
      )
    for (const entity of current.ddl) {
      const old = O.getOrUndefined(MutableHashMap.get(previous, key(entity)))
      if (!isDeepStrictEqual(old, entity))
        return yield* fail(
          `Update the migration snapshot for ${key(entity)}. Stored ${Formatter.format(old)}. Declared ${Formatter.format(entity)}.`
        )
      MutableHashMap.remove(previous, key(entity))
    }
    for (const extra of MutableHashMap.keys(previous))
      return yield* fail(`Remove the obsolete entry ${extra} from the snapshot by generating a migration.`)
    const { D1Test, D1TestOptions } = yield* Effect.tryPromise({
      try: () => import("@beep/d1/D1Test"),
      catch: failed("Load the migration database reader")
    })
    const db = D1Test.layer(D1TestOptions.make({ migrations: pathToFileURL(app.file("migrations")) }))
    const database = yield* Layer.build(db)
    yield* Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const inventory = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ name: S.String }),
        execute: () =>
          sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'`
      })(undefined)
      const names = MutableHashSet.fromIterable(A.map(inventory, (row) => row.name))
      for (const table of R.values(imports)) {
        if (!is(table, SQLiteTable)) continue
        const declared = yield* declaredShape(table)
        if (!MutableHashSet.has(names, declared.table))
          return yield* fail(`Add a migration for the missing table ${declared.table}.`)
        MutableHashSet.remove(names, declared.table)
        const actual = yield* D1Test.storedShape(declared.table)
        for (const field of R.keys(declared)) {
          const expected = field === "checks" ? A.map(declared.checks, (c) => c.sql) : declared[field]
          const found = field === "checks" ? A.map(actual.checks, (c) => c.sql) : actual[field]
          if (!isDeepStrictEqual(expected, found))
            return yield* fail(
              `Reconcile ${declared.table}.${field} with the migrations. Stored ${Formatter.format(found)}. Declared ${Formatter.format(expected)}.`
            )
        }
      }
      for (const name of names)
        if (!A.contains(accounted, name))
          return yield* fail(`Declare the migrated table ${name} or account for its owner.`)
    }).pipe(Effect.provideContext(database))
    return "The declared tables match the snapshot and the migrated database."
  }).pipe(
    Effect.scoped,
    Effect.mapError((e) => (S.is(CommandFailed)(e) ? e : failed("Check the migration folders")(e)))
  )

  const studio: MigrationsShape["studio"] = Effect.fn("Migrations.studio")(
    function* (target): Effect.fn.Return<void, CommandFailed | PlatformError.PlatformError | Config.ConfigError> {
      const state = yield* Config.String("INVENTORY_LOCAL_STATE").pipe(Config.withDefault(".wrangler/state"))
      const directory =
        target === "dev"
          ? app.file("../../.alchemy/local/d1/cloudflare-runtime-D1DatabaseObject")
          : path.resolve(app.dir, state, "v3/d1/miniflare-D1DatabaseObject")
      const entries = yield* fs
        .readDirectoryEntries(directory)
        .pipe(
          Effect.catchTag("PlatformError", (e) => (e.reason._tag === "NotFound" ? Effect.succeed([]) : Effect.fail(e)))
        )
      const files = A.filter(entries, (entry) => entry.type === "File" && Str.endsWith(".sqlite")(entry.name))
      const file = A.head(files)
      if (O.isNone(file) || files.length !== 1)
        return yield* fail(
          `Expected one local SQLite file in ${directory}, found ${files.length}. Start the ${target} target and check its state directory.`
        )
      const imports = yield* tables
      const kit = yield* Effect.tryPromise({
        try: () => import("drizzle-kit/api-sqlite"),
        catch: failed("Load Studio")
      })
      yield* Effect.tryPromise({
        try: () => kit.startStudioServer(imports, { url: `${directory}/${file.value.name}` }, { host: "127.0.0.1" }),
        catch: failed("Open the local SQLite file in Studio")
      })
      return yield* Effect.never
    },
    Effect.mapError((e) => (S.is(CommandFailed)(e) ? e : failed("Open Studio")(e)))
  )
  return { generate, check, studio }
})

/** The app's migration tools. */
export class Migrations extends Context.Service<Migrations, MigrationsShape>()(
  "@inventory/app/cli/src/commands/Db/Migrations.service/Migrations"
) {
  static readonly layer = Layer.effect(Migrations, make)
}
