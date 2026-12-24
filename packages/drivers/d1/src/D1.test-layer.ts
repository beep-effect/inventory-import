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
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as Statement from "effect/sql/Statement"

import type { D1Database } from "@cloudflare/workers-types"
import { getPlatformProxy, unstable_splitSqlQuery } from "wrangler"

import { D1Error } from "./D1.errors.ts"
import { D1, D1Binding } from "./D1.service.ts"
import { Drizzle } from "./Drizzle.service.ts"
import { IndexPart, StoredTable } from "./StoredTable.schema.ts"
import { $I } from "./internal/identity.ts"
import { partOf } from "./internal/indexPart.ts"
import { inOrder } from "./internal/shapeOrder.ts"
import { checksIn, indexPartsIn, sqlText } from "./internal/sqlText.ts"

const emptySeeds = Effect.sync(A.empty<URL>)

/**
 * The migrations and seeds a test database is built from
 *
 * **Details**
 *
 * What a test database is built from: a folder of migrations, applied in name order, and seed files applied after
 * them, each in order. The folder is read as Alchemy reads it: one migration a folder (drizzle-kit's
 * a timestamped directory containing `migration.sql`) when it holds one such folder, and otherwise one migration a `.sql` file.
 *
 * @see {@link D1TestOptions.Encoded} for the `migrations` and `seeds` fields
 * @category models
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
  }).pipe($I.annotate("D1TestOptions", { description: "The migrations and seeds a test database is built from" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace D1TestOptions {
  /**
   * The test database configuration and its migration source.
   *
   * @see {@link D1TestOptions} for the schema that checks the `migrations` and `seeds` fields
   * @category models
   */
  export interface Encoded {
    readonly migrations: URL
    readonly seeds?: ReadonlyArray<URL>
  }
}

/** drizzle-kit's folder for one migration: the fourteen digits of its time, then its name (`20261118191225_0001_init`). */
const migrationFolder = /^\d{14}_.+/

/**
 * The migration files of a folder in application order. It reads `migration.sql` from timestamped directories when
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
const socketKept = Duration.seconds(1)

/**
 * A statement that comes a second or more after the one before it first lets Node's event loop take one turn.
 *
 * Miniflare sends each statement to workerd over a kept socket and lets an idle one go after `socketKept`, by a timer,
 * before workerd closes it at its own limit. Workerd closes an idle socket after 15 s. A test whose code holds the
 * event loop that long (the review of a file of 50,000 rows, on a loaded runner) keeps the timer from running, so the
 * next statement goes out on a socket workerd has closed: "fetch failed", "SocketError: other side closed". Measured on
 * this database: with the loop held 13, 14 and 14.5 s the next statement was answered; held 15 and 16 s it failed;
 * held 16, 20 and 25 s with one turn first, every statement reconnected. The turn is given only after a second
 * without one, measured on Node's monotonic clock because the timers are real even when the test uses TestClock.
 * Statements in one batch follow each other at once. Better Auth's statements go
 * through the raw binding and are not covered; none of them follows a long hold.
 */
const turnAfterIdle = (): Statement.Transformer => {
  const clock = Clock.Clock.defaultValue()
  const last = MutableRef.make(clock.monotonicTimeNanosUnsafe())
  return (statement) =>
    Effect.suspend(() => {
      const now = clock.monotonicTimeNanosUnsafe()
      const idle = Duration.nanos(now - MutableRef.get(last))
      MutableRef.set(last, now)
      return Duration.isLessThan(idle, socketKept) ? Effect.succeed(statement) : Effect.as(oneTurn, statement)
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

/** A table's or an index's own row of `sqlite_master`: the statement that made it. */
class MasterRow extends S.Opaque<MasterRow, { readonly brand: unique symbol }>()(
  S.Struct({
    sql: S.String.pipe(S.annotateKey({ description: "The CREATE statement, as SQLite keeps it" }))
  }).pipe($I.annotate("MasterRow", { description: "One row of sqlite_master" }))
) {}

/** One row of `PRAGMA table_xinfo`. */
class ColumnInfo extends S.Opaque<ColumnInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The column's name" })),
    type: S.String.pipe(S.annotateKey({ description: "The declared type, as written" })),
    notnull: S.Int.pipe(S.annotateKey({ description: "1 when the column refuses NULL" })),
    dflt_value: S.NullOr(S.String).pipe(S.annotateKey({ description: "The default as written, or null" })),
    pk: S.Int.pipe(S.annotateKey({ description: "The column's place in the primary key, 0 when not in it" }))
  }).pipe($I.annotate("ColumnInfo", { description: "One row of PRAGMA table_xinfo" }))
) {}

/** One row of `PRAGMA foreign_key_list`: one column of one foreign key. */
class ForeignKeyInfo extends S.Opaque<ForeignKeyInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "Which foreign key of the table" })),
    seq: S.Int.pipe(S.annotateKey({ description: "The column's place in the key" })),
    table: S.String.pipe(S.annotateKey({ description: "The table pointed at" })),
    from: S.String.pipe(S.annotateKey({ description: "The column that points" })),
    to: S.String.pipe(S.annotateKey({ description: "The column pointed at" })),
    on_update: S.String.pipe(S.annotateKey({ description: "What changing the parent's key does" })),
    on_delete: S.String.pipe(S.annotateKey({ description: "What deleting the parent does" }))
  }).pipe($I.annotate("ForeignKeyInfo", { description: "One row of PRAGMA foreign_key_list" }))
) {}

/** One row of `PRAGMA index_list`. */
class IndexInfo extends S.Opaque<IndexInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The index's name" })),
    unique: S.Int.pipe(S.annotateKey({ description: "1 when the index is unique" })),
    origin: S.String.pipe(S.annotateKey({ description: "c: CREATE INDEX; u: a UNIQUE constraint; pk: the key" })),
    partial: S.Int.pipe(S.annotateKey({ description: "1 when the index has a WHERE" }))
  }).pipe($I.annotate("IndexInfo", { description: "One row of PRAGMA index_list" }))
) {}

/** One row of `PRAGMA index_xinfo`: one part of an index's key, or a column it carries. */
class IndexPartInfo extends S.Opaque<IndexPartInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    seqno: S.Int.pipe(S.annotateKey({ description: "The part's place in the index" })),
    cid: S.Int.pipe(S.annotateKey({ description: "The column's place in the table; -2 for an expression" })),
    name: S.NullOr(S.String).pipe(S.annotateKey({ description: "The column's name; null for an expression" })),
    desc: S.Int.pipe(S.annotateKey({ description: "1 when the part is descending" })),
    coll: S.String.pipe(S.annotateKey({ description: "The part's collation" })),
    key: S.Int.pipe(S.annotateKey({ description: "1 for a part of the key, 0 for a column the index carries" }))
  }).pipe($I.annotate("IndexPartInfo", { description: "One row of PRAGMA index_xinfo" }))
) {}

/** A name as SQLite quotes it: in double quotes, each double quote in it doubled. */
const quotedName = (name: string): string => `"${Str.replaceAll('"', '""')(name)}"`

const withoutRowidWords = /\)\s*WITHOUT\s+ROWID\s*;?\s*$/iu
const whereClause = /\)\s+WHERE\s+([\s\S]+?)\s*;?\s*$/iu

/**
 * Rows of one statement, decoded by `Row`: a failure of the statement or of the decode is a `D1Error`.
 */
const rowsOf = <Row extends S.Constraint>(Row: Row) =>
  Effect.fnUntraced(function* (
    statement: Effect.Effect<ReadonlyArray<unknown>, SqlError.SqlError>
  ): Effect.fn.Return<ReadonlyArray<Row["Type"]>, D1Error, Row["DecodingServices"]> {
    const rows = yield* statement.pipe(Effect.mapError(D1Error.atExecution))
    return yield* S.decodeEffect(S.Array(Row))(rows).pipe(Effect.mapError(D1Error.during("Decode", 0)))
  })

/** The failure of a read that found nothing where SQLite always has something. */
const missing = (what: string): D1Error => new Cause.NoSuchElementError(what).pipe(D1Error.atExecution)

/** The statement that made `name`, a table or an index, from `sqlite_master`. */
const madeBy = Effect.fnUntraced(function* (name: string): Effect.fn.Return<string, D1Error, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const rows = yield* rowsOf(MasterRow)(sql`SELECT sql FROM sqlite_master WHERE name = ${name}`)
  return yield* O.match(A.head(rows), {
    onNone: () => Effect.fail(missing(`No table or index named ${name}`)),
    onSome: (row) => Effect.succeed(row.sql)
  })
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
   * What the database holds of `table`, read from SQLite itself: `PRAGMA table_xinfo`, `foreign_key_list`,
   * `index_list` and `index_xinfo`, and its checks and index expressions from the statements `sqlite_master` keeps.
   * An index SQLite made for the primary key is left out (the columns hold the key); one made for a UNIQUE constraint
   * is a unique constraint. Compared with `declaredShape` (`@beep/d1/DrizzleShape`), it says whether a table file
   * declares what the migrations built.
   */
  static readonly storedShape = Effect.fnUntraced(function* (
    table: string
  ): Effect.fn.Return<StoredTable, D1Error, SqlClient.SqlClient> {
    const sql = yield* SqlClient.SqlClient
    const quoted = quotedName(table)
    const created = yield* madeBy(table)
    const columns = yield* rowsOf(ColumnInfo)(sql.unsafe(`PRAGMA table_xinfo(${quoted})`))
    const names = A.map(columns, (column) => column.name)
    const keyColumns = yield* rowsOf(ForeignKeyInfo)(sql.unsafe(`PRAGMA foreign_key_list(${quoted})`))
    const keys = R.collect(
      A.groupBy(keyColumns, (column) => `${column.id}`),
      (_, parts) =>
        A.sort(
          parts,
          Order.mapInput(Order.Number, (part: ForeignKeyInfo) => part.seq)
        )
    )
    const indexes = yield* rowsOf(IndexInfo)(sql.unsafe(`PRAGMA index_list(${quoted})`))
    const made = A.filter(indexes, (index) => index.origin === "c")
    const madeIndexes = yield* Effect.forEach(
      made,
      Effect.fnUntraced(function* (index): Effect.fn.Return<Record<string, unknown>, D1Error, SqlClient.SqlClient> {
        const statement = yield* madeBy(index.name)
        const texts = indexPartsIn(statement)
        const parts = yield* rowsOf(IndexPartInfo)(sql.unsafe(`PRAGMA index_xinfo(${quotedName(index.name)})`))
        const keyParts = A.sort(
          A.filter(parts, (part) => part.key === 1),
          Order.mapInput(Order.Number, (part: IndexPartInfo) => part.seqno)
        )
        return {
          name: index.name,
          unique: index.unique === 1,
          parts: yield* Effect.forEach(
            keyParts,
            (part) =>
              O.match(O.fromNullOr(part.name), {
                onNone: () =>
                  O.match(A.get(texts, part.seqno), {
                    onNone: () => Effect.fail(missing(`No part ${part.seqno} in ${index.name}`)),
                    onSome: (text) => Effect.succeed(partOf({ text, columns: names }))
                  }),
                onSome: (name) =>
                  Effect.succeed(
                    IndexPart.cases.Column.make({ name, collation: part.coll, descending: part.desc === 1 })
                  )
              }),
            { concurrency: 1 }
          ),
          ...R.getSomes({
            where: O.some(statement).pipe(
              O.filter(() => index.partial === 1),
              O.flatMap((text) =>
                O.flatMap(O.fromNullishOr(whereClause.exec(text)), (found) =>
                  O.map(O.fromNullishOr(found[1]), (where) => sqlText(where, names))
                )
              )
            )
          })
        }
      }),
      { concurrency: 1 }
    )
    const uniques = yield* Effect.forEach(
      A.filter(indexes, (index) => index.origin === "u"),
      Effect.fnUntraced(function* (index): Effect.fn.Return<Record<string, unknown>, D1Error, SqlClient.SqlClient> {
        const parts = yield* rowsOf(IndexPartInfo)(sql.unsafe(`PRAGMA index_xinfo(${quotedName(index.name)})`))
        return {
          columns: A.filterMap(
            A.sort(
              A.filter(parts, (part) => part.key === 1),
              Order.mapInput(Order.Number, (part: IndexPartInfo) => part.seqno)
            ),
            Filter.fromPredicateOption((part) => O.fromNullOr(part.name))
          )
        }
      }),
      { concurrency: 1 }
    )
    const read = {
      table,
      columns: A.map(columns, (column) => ({
        name: column.name,
        type: column.type,
        notNull: column.notnull === 1,
        defaultValue: column.dflt_value,
        primaryKey: column.pk
      })),
      foreignKeys: A.map(keys, (parts) => {
        const first = A.headNonEmpty(parts)
        return {
          columns: A.map(parts, (part) => part.from),
          foreignTable: first.table,
          foreignColumns: A.map(parts, (part) => part.to),
          onDelete: first.on_delete,
          onUpdate: first.on_update
        }
      }),
      indexes: madeIndexes,
      uniques,
      checks: A.map(checksIn(created), (check) => ({
        ...R.getSomes({ name: check.name }),
        sql: sqlText(check.sql, names)
      })),
      withoutRowid: withoutRowidWords.test(created)
    }
    return yield* StoredTable.decodeUnknownEffect(read).pipe(
      Effect.mapBoth({ onSuccess: inOrder, onFailure: D1Error.during("Decode", 0) })
    )
  })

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
      Layer.provideMerge(
        D1Binding.pipe(
          Effect.map((db) => D1.layer({ db })),
          Layer.unwrap
        )
      ),
      Layer.provide(binding),
      Layer.merge(Layer.succeed(Statement.CurrentTransformer, turnAfterIdle()))
    )
  }
}
