/**
 * Drizzle on D1, through its Effect integration (`drizzle-orm/effect-d1`) over the `D1Client` a Worker already
 * provides. A read is a select built with Drizzle's core builders and run as an Effect (`Drizzle.query`); a write is
 * built with Drizzle and run as a statement of our own `D1.run` or `D1.batch` (`Drizzle.statement`), beside any
 * hand-written statement, so every atomic write stays one D1 batch.
 *
 * **Details**
 *
 * The rules not to break are held by what the service gives, not by review alone: effect-d1 has no batch, and its
 * `db.transaction` dies on D1, so the service never hands out the database itself. A read sees only the select
 * builders (`DrizzleReads`), so an insert, `run`, `transaction` or `db.query` does not compile there; the write
 * builders exist only inside `Drizzle.statement`'s `build`, which returns a query, not an Effect. Building the layer
 * runs no query, so the model Worker's client, opened once per execution, is touched only when a query runs. Bound
 * values never reach an error: `paramsInErrors` stays off.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Statement from "effect/sql/Statement"

import { Column, SQL, is } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1"

import { D1BoundValuesLimit, D1Error, D1TooManyValues, DrizzleAnswerRefused } from "./D1.errors.ts"
import type { Pending } from "./D1.service.ts"
import { $I } from "./internal/identity.ts"
import { pendingStatement } from "./internal/pending.ts"

/** effect-d1's database with no relations, as `make` gives it. Never handed out whole. */
type Database = SQLiteD1Drizzle.EffectSQLiteD1Database

/**
 * The builders a read may use: a select, a distinct select, a CTE and a count, each run as an Effect. None of them
 * writes, so an insert, an update, a delete, `run`, `transaction` or `db.query` built from here does not compile.
 *
 * @category models
 */
export interface DrizzleReads extends Pick<Database, "select" | "selectDistinct" | "$with" | "$count"> {
  /** `db.with(...)`: the selects that run with its CTEs, and no write. */
  readonly with: (
    ...queries: Parameters<Database["with"]>
  ) => Pick<ReturnType<Database["with"]>, "select" | "selectDistinct">
}

/**
 * The builders a write is built with, given only inside `Drizzle.statement`'s `build`: an insert, an update or a
 * delete, and the selects and CTEs one may hold. `build` returns the query; it is never run as an Effect.
 *
 * @category models
 */
export interface DrizzleBuilders extends Pick<
  Database,
  "select" | "selectDistinct" | "$with" | "$count" | "with" | "insert" | "update" | "delete"
> {}

/**
 * A query Drizzle built, as far as the bridge reads it: its SQL and the values it binds.
 *
 * @category models
 */
export interface DrizzleBuilt {
  readonly toSQL: () => { readonly sql: string; readonly params: ReadonlyArray<unknown> }
}

/**
 * What `Drizzle` holds: the select builders for a read, and the bridge that turns a query built from the write
 * builders into a statement on the same `D1Client`, for `D1.run` and `D1.batch`.
 *
 * @category services
 */
export interface DrizzleShape {
  /** The select builders, each run as an Effect on effect-d1. */
  readonly reads: DrizzleReads
  /**
   * The statement of a query built from the write builders. A builder that throws, an answer that names a field D1
   * would answer under another name (`DrizzleAnswerRefused`), or more bound values than D1 takes
   * (`D1TooManyValues`) is a `D1Error` at `encode`, and nothing is sent.
   */
  readonly prepare: (
    build: (db: DrizzleBuilders) => DrizzleBuilt
  ) => Effect.Effect<Statement.Statement<unknown>, D1Error>
}

/** One field a built query answers with: its key, and the field, or nothing for a nested selection. */
interface Answered {
  readonly key: string
  readonly field: unknown
}

/**
 * The fields a built query answers with, as drizzle keeps them on the builder: a write's RETURNING
 * (`config.returning`, ordered with the path to each key) or a select's fields (`config.fields`). None for a write
 * without RETURNING. drizzle marks `config` internal; the pin is exact (TB-1), and a slow test reads both.
 */
const answeredBy = (built: unknown): ReadonlyArray<Answered> => {
  const config = P.hasProperty(built, "config") ? built.config : undefined
  if (P.hasProperty(config, "returning") && A.isArray(config.returning)) {
    return A.map(config.returning, (entry: unknown): Answered => {
      const path = P.hasProperty(entry, "path") && A.isArray(entry.path) ? entry.path : []
      return {
        key: A.join(A.map(path, String), "."),
        field: path.length === 1 && P.hasProperty(entry, "field") ? entry.field : undefined
      }
    })
  }
  if (P.hasProperty(config, "fields") && P.isObject(config.fields)) {
    return A.map(R.toEntries(config.fields), ([key, field]) => ({ key, field }))
  }
  return []
}

/**
 * A field D1 answers under its own key: a column whose stored name is the key, or an expression named with `.as` by
 * the key itself (drizzle writes `<expression> as "<key>"`, so a count or a minimum comes back under the key).
 */
const answersAsStored = ({ key, field }: Answered): boolean =>
  (is(field, Column) && field.name === key) || (is(field, SQL.Aliased) && field.fieldAlias === key)

/** The bridge on effect-d1's database: build, read the answer's fields and the bound values, then the statement. */
const prepareOn = (db: Database & { readonly $client: D1Client.D1Client }) =>
  Effect.fnUntraced(function* (
    build: (builders: DrizzleBuilders) => DrizzleBuilt
  ): Effect.fn.Return<Statement.Statement<unknown>, D1Error> {
    const built = yield* Effect.try({ try: () => build(db), catch: D1Error.during("Encode", 0) })
    const query = yield* Effect.try({ try: () => built.toSQL(), catch: D1Error.during("Encode", 0) })
    const refused = A.findFirst(answeredBy(built), (field) => !answersAsStored(field))
    if (O.isSome(refused)) {
      return yield* D1Error.during("Encode", 0)(DrizzleAnswerRefused.make({ field: refused.value.key }))
    }
    yield* boundValuesFit(query.params.length)
    return db.$client.unsafe(query.sql, query.params)
  })

/** Fails at `encode` when a statement binds more values than D1 takes. */
const boundValuesFit = (values: number): Effect.Effect<void, D1Error> =>
  values > D1BoundValuesLimit
    ? D1TooManyValues.make({ values, limit: D1BoundValuesLimit }).pipe(D1Error.during("Encode", 0), Effect.fail)
    : Effect.void

/**
 * Drizzle on D1: the select builders for a read (`Drizzle.query`), and writes built with Drizzle for `D1.run` and
 * `D1.batch` (`Drizzle.statement`).
 *
 * **Example** (Inserting a typed row and reading its stored text)
 *
 * ```ts
 * import * as SqlSchema from "effect/sql/SqlSchema"
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import * as SqlClient from "effect/sql/SqlClient"
 * import { sqliteTable, text } from "drizzle-orm/sqlite-core"
 * import { D1, NoRows } from "@beep/d1/D1"
 * import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
 * import { Drizzle } from "@beep/d1/Drizzle"
 *
 * const migrations = new URL("./test/fixtures/note migrations/", import.meta.resolve("@beep/d1/package.json"))
 * const database = D1Test.layer(D1TestOptions.make({ migrations }))
 * const note = sqliteTable("note", { id: text("id").primaryKey(), body: text("body").notNull() })
 * const write = Effect.gen(function* () {
 *   const insert = yield* Drizzle.statement({
 *     Request: S.Struct({ id: S.String, body: S.String }), Result: NoRows,
 *     build: ({ request, db }) => db.insert(note).values(request)
 *   })
 *   const d1 = yield* D1
 *   yield* d1.batch([insert({ id: "first", body: "A note" })])
 *   const sql = yield* SqlClient.SqlClient
 *   return yield* SqlSchema.findAll({ Request: S.Void, Result: S.Struct({ body: S.String }), execute: () => sql`SELECT body FROM note WHERE id = 'first'` })(undefined)
 * })
 * const saved = await Effect.runPromise(write.pipe(Effect.provide(database)))
 * A.map(saved, (row) => row.body) // => ["A note"]
 * ```
 *
 * @category services
 */
export class Drizzle extends Context.Service<Drizzle, DrizzleShape>()($I.id("Drizzle")) {
  /**
   * `Drizzle` over the `D1Client` in context, with drizzle's no-op query logger (the client already opens a span for
   * each statement). It runs no query while it is built.
   */
  static readonly layer: Layer.Layer<Drizzle, never, D1Client.D1Client> = SQLiteD1Drizzle.make({
    paramsInErrors: false
  }).pipe(
    Effect.map((db) => Drizzle.of({ reads: db, prepare: prepareOn(db) })),
    Layer.effect(Drizzle),
    Layer.provide(SQLiteD1Drizzle.EffectLogger.Default)
  )

  /**
   * Build a pending Drizzle statement for `D1.run` or `D1.batch`.
   *
   * **Details**
   *
   * The store resolves the builder when its layer is built. Each call encodes its request with `Request`,
   * builds the query from the encoded value and hands
   * its SQL and values to the `D1Client`. A builder that throws (as `set({})` does), more than 100 bound values, or
   * an answered field that is not a column under its own stored name is a `D1Error` at `encode`, and nothing is sent.
   *
   * `Result` decodes the rows as D1 answers them, not as Drizzle would map them: each keyed by its stored column name
   * and holding its stored value (an integer, not a boolean; text, not parsed JSON). So a RETURNING (or a select)
   * answers columns under their own stored names, as `.returning()` and `.returning({ id: t.id })` do, and an
   * expression only under the name its `.as` gives it, keyed by that name (`{ n: sql\`count(*)\`.as("n") }`); a
   * column under another key (`{ itemId: t.id }`), or an expression without `.as` or under another key, is refused.
   * `NoRows` decodes a write without RETURNING.
   */
  static readonly statement = Effect.fnUntraced(function* <
    Req extends S.Constraint,
    Res extends S.Constraint
  >(options: {
    readonly Request: Req
    readonly Result: Res
    readonly build: (input: { readonly request: Req["Encoded"]; readonly db: DrizzleBuilders }) => DrizzleBuilt
  }): Effect.fn.Return<
    (request: Req["Type"]) => Pending<Res["Type"], D1Error, Req["EncodingServices"] | Res["DecodingServices"]>,
    never,
    Drizzle
  > {
    const drizzle = yield* Drizzle
    return pendingStatement({
      Request: options.Request,
      Result: options.Result,
      prepare: (encoded) => drizzle.prepare((db) => options.build({ request: encoded, db }))
    })
  })

  /**
   * A read built with Drizzle's select builders and run on effect-d1, as `SqlSchema.findAll` and `findOneOption` take
   * it for `execute`, so its rows decode through the row schema. A builder that throws, or a select that binds more
   * than 100 values, is a `D1Error` at `encode`, and nothing is sent; a query that fails is one at `execute`,
   * drizzle's `EffectDrizzleQueryError` kept as its cause.
   */
  static readonly query = Effect.fnUntraced(function* <A>(
    build: (db: DrizzleReads) => Effect.Effect<A, EffectDrizzleQueryError>
  ): Effect.fn.Return<A, D1Error, Drizzle> {
    const drizzle = yield* Drizzle
    const query = yield* Effect.try({ try: () => build(drizzle.reads), catch: D1Error.during("Encode", 0) })
    if (P.hasProperty(query, "toSQL") && P.isFunction(query.toSQL)) {
      const toSQL = query.toSQL
      const built = yield* Effect.try({ try: (): unknown => toSQL.call(query), catch: D1Error.during("Encode", 0) })
      yield* boundValuesFit(P.hasProperty(built, "params") && A.isArray(built.params) ? built.params.length : 0)
    }
    return yield* query.pipe(Effect.mapError(D1Error.atExecution))
  })
}

/**
 * The read runner of the `Drizzle` in context, resolved once: a select built from the read builders, run as an Effect
 * that asks for no service, for `SqlSchema`'s `execute`.
 *
 * **When to use**
 *
 * Where a store's Layer is built, so a method of its port reads through `Drizzle.query` without asking for `Drizzle`.
 *
 * @category programs
 */
export const drizzleReads = Effect.gen(function* () {
  const drizzle = yield* Drizzle
  return <A>(build: (db: DrizzleReads) => Effect.Effect<A, EffectDrizzleQueryError>) =>
    Drizzle.query(build).pipe(Effect.provideService(Drizzle, drizzle))
})
