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
import * as HashSet from "effect/HashSet"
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
import { SQLiteTable, getTableConfig } from "drizzle-orm/sqlite-core"

import { declaredShape } from "@beep/d1/DrizzleShape"
import type { StoredTable } from "@beep/d1/StoredTable"
import { FileType } from "@beep/schema/FileType"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { tableSources } from "../../../../drizzle.config.ts"
import { $I } from "../../../../src/internal/identity.ts"
import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"

const Snapshot = S.fromJsonString(
  S.Struct({
    // literal-case: Drizzle snapshot dialect.
    dialect: S.Literal("sqlite"),
    // literal-case: Drizzle snapshot version.
    version: S.Literal("7"),
    id: S.String.check(S.isUUID()),
    prevIds: S.NonEmptyArray(S.String.check(S.isUUID())),
    renames: S.Array(S.String),
    ddl: S.Array(S.JsonObject)
  }),
  { space: 2 }
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) })))
type Snapshot = typeof Snapshot.Type

const fail = (message: string) => CommandFailed.make({ message })

/** The database development operations. */
interface MigrationsShape {
  readonly generate: (request: {
    readonly name: string
    readonly custom: boolean
  }) => Effect.Effect<string, CommandFailed>
  readonly check: Effect.Effect<string, CommandFailed>
  // literal-case: Studio targets are command-line arguments.
  readonly studio: (target: "dev" | "vite") => Effect.Effect<void, CommandFailed>
}

const searchTables = [
  "itemSearch",
  "itemSearch_data",
  "itemSearch_idx",
  "itemSearch_content",
  "itemSearch_docsize",
  "itemSearch_config",
  "itemRowSearch",
  "itemRowSearch_data",
  "itemRowSearch_idx",
  "itemRowSearch_content",
  "itemRowSearch_docsize",
  "itemRowSearch_config"
]
const triggers = [
  "item_search_insert",
  "item_search_update",
  "item_search_delete",
  "itemRow_search_insert",
  "itemRow_search_update",
  "itemRow_search_delete",
  "confirmPlanGeneration"
]
const accounted = [...searchTables, "d1_migrations", "__alchemy_migrations", "__drizzle_migrations"]

type TableConfig = ReturnType<typeof getTableConfig>

/** Whether a value a table file exports is a Drizzle SQLite table. */
const isTable = (value: unknown): value is SQLiteTable => is(value, SQLiteTable)

/** The first column of a table whose SQL name an earlier column already has. */
const repeatedColumn = (config: TableConfig): O.Option<string> =>
  O.map(
    A.findFirst(config.columns, (column, at) => A.some(A.take(config.columns, at), (c) => c.name === column.name)),
    (column) => `Give each declared column of ${config.name} a distinct SQL name. The name ${column.name} occurs twice.`
  )

/** The first check of a table not named `<table>_<column>_<rule>` after one of its columns. */
const misnamedCheck = (config: TableConfig): O.Option<string> =>
  O.map(
    A.findFirst(
      A.map(config.checks, (declared) => declared.name),
      (name) =>
        !A.some(config.columns, (column) =>
          new RegExp(`^${config.name}_${column.name}_[A-Za-z][A-Za-z0-9]*$`).test(name)
        )
    ),
    (name) => `Name the check ${name} of ${config.name} <table>_<column>_<rule>, after one of its columns.`
  )

/** The first column of a table with no named check of its own. */
const uncheckedColumn = (config: TableConfig): O.Option<string> => {
  const checks = A.map(config.checks, (declared) => declared.name)
  return O.map(
    A.findFirst(config.columns, (column) => !A.some(checks, Str.startsWith(`${config.name}_${column.name}_`))),
    (column) =>
      `Give ${config.name}.${column.name} a named check, ${config.name}_${column.name}_<rule>: derive it from the table's row, or write it by hand with a property test as its twin.`
  )
}

/**
 * The first problem with one declared table: a repeated column name, then the checks law (each check is named
 * <table>_<column>_<rule> after a column of its table, and every column has one, derived from the table's row or
 * written by hand with a property test as its twin).
 */
const tableProblem = (config: TableConfig): O.Option<string> =>
  repeatedColumn(config).pipe(
    O.orElse(() => misnamedCheck(config)),
    O.orElse(() => uncheckedColumn(config))
  )

/** A row of the migrated database's catalog, as the checks read it: one table or trigger with its SQL. */
type CatalogRow = { readonly name: string; readonly type: string; readonly sql: string }

/** The migration triggers' problem: the catalog's triggers differ from the expected ones. */
const triggerProblem = (inventory: ReadonlyArray<CatalogRow>): O.Option<string> => {
  const triggerNames = A.map(
    // literal-case: SQLite catalog object type.
    A.filter(inventory, (row) => S.is(S.Literal("trigger"))(row.type)),
    (row) => row.name
  )
  return isDeepStrictEqual(A.sort(triggerNames, Str.Order), A.sort(triggers, Str.Order))
    ? O.none()
    : O.some(
        `Restore the migration triggers. Expected ${Formatter.format(triggers)}, found ${Formatter.format(triggerNames)}.`
      )
}

/** Whether the catalog's confirmPlanPiece keeps its deferred cascading foreign key to confirmPlan. */
const hasDeferredPlanKey = (row: CatalogRow) =>
  row.name === "confirmPlanPiece" &&
  /REFERENCES confirmPlan \(organizationId, commandId\)\s+ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED/i.test(
    row.sql
  )

/** The first problem with the tables written by hand in SQL: the FTS5 search table, its shadows and the plan key. */
const handWrittenProblem = (physical: ReadonlyArray<CatalogRow>): O.Option<string> => {
  const missing = A.findFirst(searchTables, (name) => !A.some(physical, (row) => row.name === name))
  if (O.isSome(missing)) return O.some(`Restore the FTS5 search table or its shadow ${missing.value}.`)
  const notFts = A.findFirst(
    ["itemSearch", "itemRowSearch"],
    (name) => !A.some(physical, (row) => row.name === name && /\bUSING\s+fts5\s*\(/i.test(row.sql))
  )
  if (O.isSome(notFts)) return O.some(`Restore ${notFts.value} as an FTS5 virtual table.`)
  return A.some(physical, hasDeferredPlanKey)
    ? O.none()
    : O.some("Restore the confirmPlanPiece foreign key as DEFERRABLE INITIALLY DEFERRED.")
}

/** One part of a stored table as compared: a check by its SQL, any other part as it is. */
const comparedPart = ({ shape, field }: { readonly shape: StoredTable; readonly field: keyof StoredTable }) =>
  field === "checks" ? A.map(shape.checks, (c) => c.sql) : shape[field]

/** The first part of a declared table that differs from the migrated one, said with what to do. */
const shapeMismatch = ({
  declared,
  actual
}: {
  readonly declared: StoredTable
  readonly actual: StoredTable
}): O.Option<string> =>
  O.map(
    A.findFirst(
      R.keys(declared),
      (field) => !isDeepStrictEqual(comparedPart({ shape: declared, field }), comparedPart({ shape: actual, field }))
    ),
    (field) => {
      const columnOrder =
        field === "columns"
          ? " For ALTER TABLE ADD COLUMN, put the new column last in the table declaration, then regenerate your new migration and its snapshot."
          : ""
      return `Reconcile ${declared.table}.${field} with the migrations. Stored ${Formatter.format(comparedPart({ shape: actual, field }))}. Declared ${Formatter.format(comparedPart({ shape: declared, field }))}.${columnOrder}`
    }
  )

const make = Effect.gen(function* () {
  const app = yield* App
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const kitSdk = Effect.tryPromise({
    try: () => import("drizzle-kit/cli"),
    catch: CommandFailed.fromOperationError("Load drizzle-kit")
  })
  const tables = Effect.gen(function* () {
    const files = yield* fs
      .glob(tableSources, { root: app.file("../..") })
      .pipe(CommandFailed.mapOperationError("Read the configured table files"))
    const modules = yield* Effect.forEach(
      files,
      (file) =>
        Effect.tryPromise({
          try: () => import(pathToFileURL(app.file("../..", file)).href),
          catch: CommandFailed.fromOperationError(`Read ${file}`)
        }),
      { concurrency: 1 }
    )
    const imports = R.fromEntries(A.flatMap(modules, (mod: Readonly<Record<string, unknown>>) => R.toEntries(mod)))
    const problem = A.findFirst(A.filter(R.values(imports), isTable), (table) => tableProblem(getTableConfig(table)))
    if (O.isSome(problem)) return yield* fail(problem.value)
    const kit = yield* kitSdk
    const validated = yield* Effect.tryPromise({
      try: () => kit.exportSql({ config: app.file("drizzle.config.ts") }),
      catch: CommandFailed.fromOperationError("Validate the table declarations")
    })
    if ("error" in validated)
      return yield* fail(
        `Repair the table declarations before generating a snapshot: ${Formatter.format(validated.error)}.`
      )
    return imports
  })

  const snapshotOf = (imports: Readonly<Record<string, unknown>>) =>
    Effect.tryPromise({
      try: () => import("drizzle-kit/payload/sqlite"),
      catch: CommandFailed.fromOperationError("Load the snapshot generator")
    }).pipe(
      Effect.flatMap((kit) =>
        Effect.tryPromise({
          try: () => kit.generateDrizzleJson(imports),
          catch: CommandFailed.fromOperationError("Read the declared tables")
        })
      )
    )

  const generate: MigrationsShape["generate"] = Effect.fn("Migrations.generate")(function* ({
    name,
    custom
  }): Effect.fn.Return<string, CommandFailed> {
    if (!/^[a-z0-9]+(?:_[a-z0-9]+)*$/u.test(name))
      return yield* fail("Give --name a migration name in lower snake_case, such as add_item_index.")
    const imports = yield* tables
    const kit = yield* kitSdk
    const result = yield* Effect.tryPromise({
      try: () => kit.generate({ config: app.file("drizzle.config.ts"), name, custom }),
      catch: CommandFailed.fromOperationError("Generate the migration")
    })
    // literal-case: Drizzle generator status.
    if (S.is(S.Struct({ status: S.Literal("no_changes") }))(result)) return "The tables match the migration snapshot."
    if ("migration_path" in result) {
      if (custom) {
        const current = yield* snapshotOf(imports)
        const file = path.join(path.dirname(result.migration_path), "snapshot.json")
        yield* Effect.gen(function* () {
          const raw = yield* fs.readFileString(file)
          const snapshot = yield* Snapshot.decodeEffect(raw)
          const temporary = yield* fs.makeTempFileScoped({ directory: path.dirname(file) })
          const content = yield* Snapshot.encodeEffect({ ...snapshot, ddl: current.ddl })
          yield* fs.writeFileString(temporary, content)
          yield* fs.rename(temporary, file)
        }).pipe(Effect.scoped, CommandFailed.mapOperationError(`Record the declarations in ${file}`))
      }
      return `Review the migration at ${result.migration_path}.`
    }
    if ("unresolved" in result)
      return yield* fail(
        `Write the intended SQL with db make-migrations --name ${name} --custom. Review the ambiguous change: ${Formatter.format(result)}`
      )
    return yield* fail(`Review the schema changes before generating a migration: ${Formatter.format(result)}`)
  })

  const check = Effect.gen(function* () {
    const imports = yield* tables
    const current = yield* snapshotOf(imports)
    const folders = yield* fs.readDirectory(app.file("migrations"))
    const ordered = A.sort(
      A.filter(folders, (name) => /^\d{14}_/.test(name)),
      Str.Order
    )
    const baseline = "20261201022556_0014_import_batch_rows"
    const origin = "00000000-0000-0000-0000-000000000000"
    const validParents = ({
      known,
      folder,
      parents
    }: {
      readonly known: HashSet.HashSet<string>
      readonly folder: string
      readonly parents: ReadonlyArray<string>
    }) =>
      folder === baseline
        ? isDeepStrictEqual(parents, [origin])
        : A.dedupe(parents).length === parents.length && A.every(parents, (parent) => HashSet.has(known, parent))
    const { latest, leaves } = yield* Effect.reduce(
      ordered,
      () => ({ known: HashSet.empty<string>(), leaves: HashSet.empty<string>(), latest: O.none<Snapshot>() }),
      Effect.fnUntraced(function* (history, folder): Effect.fn.Return<
        {
          readonly known: HashSet.HashSet<string>
          readonly leaves: HashSet.HashSet<string>
          readonly latest: O.Option<Snapshot>
        },
        CommandFailed | S.SchemaError | PlatformError.PlatformError
      > {
        const { known, leaves } = history
        const migration = yield* fs.readFileString(app.file("migrations", folder, "migration.sql"))
        if (/^\s*PRAGMA\s+foreign_keys\b/im.test(migration))
          return yield* fail(`Write the rebuild in ${folder} with --custom and remove PRAGMA foreign_keys.`)
        const file = app.file("migrations", folder, "snapshot.json")
        if (folder < baseline && !(yield* fs.exists(file))) return history
        const raw = yield* fs.readFileString(file)
        const stored = yield* Snapshot.decodeEffect(raw)
        const parents = stored.prevIds
        if (stored.id === origin || HashSet.has(known, stored.id))
          return yield* fail(`Give the snapshot in ${folder} a unique ID.`)
        if (!validParents({ known, folder, parents })) return yield* fail(`Repair the snapshot parent in ${folder}.`)
        return {
          known: HashSet.add(known, stored.id),
          leaves: HashSet.add(
            A.reduce(parents, leaves, (remaining, parent) => HashSet.remove(remaining, parent)),
            stored.id
          ),
          latest: O.some(stored)
        }
      })
    )
    if (O.isNone(latest) || HashSet.size(leaves) !== 1)
      return yield* fail("Resolve the migration snapshot history to one latest snapshot.")
    const stored = latest.value
    const key = (e: Readonly<Record<string, unknown>>) => Formatter.format([e.table ?? e.name, e.entityType, e.name])
    const previous = MutableHashMap.fromIterable(A.map(stored.ddl, (e) => [key(e), e] as const))
    if (MutableHashMap.size(previous) !== stored.ddl.length)
      return yield* fail(
        "The migration snapshot repeats a schema entry. Review its DDL before generating another migration."
      )
    for (const entity of current.ddl) {
      const old = previous.pipe(MutableHashMap.get(key(entity)), O.getOrUndefined)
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
      catch: CommandFailed.fromOperationError("Load the migration database reader")
    })
    const db = D1Test.layer(D1TestOptions.make({ migrations: pathToFileURL(app.file("migrations")) }))
    const database = yield* Layer.build(db)
    yield* Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const inventory = yield* SqlSchema.findAll({
        Request: S.Void,
        // literal-case: SQLite catalog object types.
        Result: S.Struct({ name: S.String, type: S.Literals(["trigger", "table"]), sql: S.String }),
        execute: () =>
          sql`SELECT name, type, sql FROM sqlite_master WHERE type IN ('table', 'trigger') AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'`
      })(undefined)
      // literal-case: SQLite catalog object type.
      const physical = A.filter(inventory, (row) => S.is(S.Literal("table"))(row.type))
      const catalogue = O.orElse(triggerProblem(inventory), () => handWrittenProblem(physical))
      if (O.isSome(catalogue)) return yield* fail(catalogue.value)
      const names = MutableHashSet.fromIterable(A.map(physical, (row) => row.name))
      for (const table of A.filter(R.values(imports), isTable)) {
        const declared = yield* declaredShape(table)
        if (!MutableHashSet.has(names, declared.table))
          return yield* fail(`Add a migration for the missing table ${declared.table}.`)
        MutableHashSet.remove(names, declared.table)
        const mismatch = shapeMismatch({ declared, actual: yield* D1Test.storedShape(declared.table) })
        if (O.isSome(mismatch)) return yield* fail(mismatch.value)
      }
      const unaccounted = A.findFirst(names, (name) => !A.contains(accounted, name))
      if (O.isSome(unaccounted))
        return yield* fail(`Declare the migrated table ${unaccounted.value} or account for its owner.`)
    }).pipe(Effect.provideContext(database))
    return "The declared tables match the snapshot and the migrated database."
  }).pipe(
    Effect.scoped,
    Effect.mapError((e) =>
      CommandFailed.is(e) ? e : CommandFailed.fromOperationError("Check the migration folders")(e)
    )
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
      const files = A.filter(
        entries,
        (entry) =>
          FileType.is.File(entry.type) && entry.name !== "metadata.sqlite" && Str.endsWith(".sqlite")(entry.name)
      )
      const file = A.head(files)
      if (O.isNone(file) || files.length !== 1)
        return yield* fail(
          `Expected one local SQLite file in ${directory}, found ${files.length}. Start the ${target} target and check its state directory.`
        )
      const imports = yield* tables
      const kit = yield* Effect.tryPromise({
        try: () => import("drizzle-kit/api-sqlite"),
        catch: CommandFailed.fromOperationError("Load Studio")
      })
      const port = yield* Config.Port("INVENTORY_STUDIO_PORT").pipe(Config.withDefault(4983))
      yield* Effect.tryPromise({
        try: () =>
          kit.startStudioServer(imports, { url: `${directory}/${file.value.name}` }, { host: "127.0.0.1", port }),
        catch: CommandFailed.fromOperationError("Open the local SQLite file in Studio")
      })
      return yield* Effect.never
    },
    Effect.mapError((e) => (CommandFailed.is(e) ? e : CommandFailed.fromOperationError("Open Studio")(e)))
  )
  return { generate, check, studio }
})

/** The app's migration tools. */
export class Migrations extends Context.Service<Migrations, MigrationsShape>()($I.id("Migrations")) {
  static readonly layer = Layer.effect(Migrations, make)
}
