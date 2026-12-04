/**
 * Every statement the app sends to D1 passes through a Schema both ways. The values it binds are encoded by a
 * request Schema, so a row written to SQL is one the Schema accepts and the JSON handed to `json_each` is that
 * Schema's JSON; the rows it answers are decoded by a result Schema, and a write without RETURNING must answer none
 * (`NoRows`). D1 has no interactive transactions, so writes that must land together are one atomic batch.
 *
 * **Details**
 *
 * The rule not to break: a service never runs a `sql` statement on its own. A read goes through `SqlSchema`
 * (`findAll`, `findOneOption`) on the `SqlClient` this layer provides; a write, or any statement of a batch, through
 * `D1.statement`, run with `run` or `batch`.
 *
 * @packageDocumentation
 */

import * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as SqlClient from "effect/sql/SqlClient"
import type * as Statement from "effect/sql/Statement"

import type { D1Database } from "@cloudflare/workers-types"

import * as Span from "@beep/observability/Span"

import { D1BatchMismatch, D1CheckRefused, D1Error } from "./D1.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * No rows: what a write without RETURNING answers
 *
 * **Details**
 *
 * What a write without RETURNING answers: no rows. Decoding a write's answer through it turns "this statement was
 * expected to return nothing" from a comment into a check.
 *
 * @category models
 */
export const NoRows = S.Tuple([]).pipe(
  $I.annotate("NoRows", { description: "No rows: what a write without RETURNING answers" })
)

export type NoRows = typeof NoRows.Type

export declare namespace NoRows {
  /**
   * The empty result expected from a write without RETURNING.
   *
   * @category models
   */
  export type Encoded = readonly []
}

/**
 * One statement, its bound values already encoded by its request Schema, and how its answer is decoded.
 *
 * @category models
 */
export interface D1Query<A> {
  readonly statement: Statement.Statement<unknown>
  readonly decode: (rows: ReadonlyArray<unknown>) => Effect.Effect<A, S.SchemaError>
}

/**
 * A statement still to be built: its request is encoded when the Effect runs. What `D1.statement` returns.
 *
 * @category models
 */
export type Pending<A, E = D1Error, R = never> = Effect.Effect<D1Query<A>, E, R>

/**
 * The decoded answers of a batch, one per statement, in order.
 *
 * @category models
 */
export type Answers<Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>> = {
  readonly [K in keyof Queries]: Queries[K] extends Pending<infer A, unknown, unknown> ? A : never
}

type ErrorOf<Q> = Q extends Pending<unknown, infer E, unknown> ? E : never
type ServicesOf<Q> = Q extends Pending<unknown, unknown, infer R> ? R : never

/**
 * What `D1Binding` holds: the Worker's D1 binding, every member of `D1Database` as it is.
 *
 * @category services
 */
export interface D1BindingShape extends D1Database {}

/**
 * The Worker's D1 binding itself, for the one library that takes it directly (Better Auth builds its own dialect on
 * it). Everything else goes through `D1`.
 *
 * @category services
 */
export class D1Binding extends Context.Service<D1Binding, D1BindingShape>()($I.id("D1Binding")) {}

const runBatch = Effect.fn("D1.batch")(function* <E, R>({
  client,
  queries
}: {
  readonly client: D1Client.D1Client
  readonly queries: ReadonlyArray<Pending<unknown, E, R>>
}): Effect.fn.Return<ReadonlyArray<unknown>, E | D1Error, R> {
  // OpenTelemetry's name for it; the driver's own `BATCH` span beneath is the client span and holds the SQL.
  yield* Span.note({ "db.operation.batch.size": queries.length })
  const built = yield* Effect.forEach(
    queries,
    (query, index) =>
      query.pipe(Effect.mapError((error) => (S.is(D1Error)(error) ? D1Error.atStatement(index)(error) : error))),
    { concurrency: 1 }
  )
  const results = yield* client
    .batch(A.map(built, (query) => query.statement))
    .pipe(Effect.catch(D1CheckRefused.orExecution))
  yield* Span.note({ "db.response.returned_rows": A.reduce(results, 0, (total, rows) => total + rows.length) })
  // One answer is owed per statement; a pairing that drops the surplus would report success for a statement that was
  // never answered. The batch may have committed by now, so it dies with both counts instead of being tried again.
  if (results.length !== built.length) {
    return yield* Effect.die(D1BatchMismatch.make({ statements: built.length, answers: results.length }))
  }
  return yield* Effect.forEach(
    A.zip(built, results),
    ([query, rows], index) => query.decode(rows).pipe(Effect.mapError(D1Error.during("Decode", index))),
    { concurrency: 1 }
  )
}, Span.outcome())

/** TypeScript cannot carry tuple element types through a runtime map. Each answer uses its own statement's schema. */
function batchOn<const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(options: {
  readonly client: D1Client.D1Client
  readonly queries: Queries
}): Effect.Effect<Answers<Queries>, ErrorOf<Queries[number]> | D1Error, ServicesOf<Queries[number]>>
function batchOn<E, R>(options: {
  readonly client: D1Client.D1Client
  readonly queries: ReadonlyArray<Pending<unknown, E, R>>
}): Effect.Effect<ReadonlyArray<unknown>, E | D1Error, R> {
  return runBatch(options)
}

/**
 * What `D1` does: run one statement on its own, or several as one atomic batch.
 *
 * @category services
 */
export interface D1Shape {
  /**
   * Runs one statement on its own, then decodes its answer. A decode-stage failure can follow a committed write,
   * so retrying after that failure can repeat the write. A write refused by one of our named checks dies with
   * `D1CheckRefused`; every other SQL failure is a `D1Error` at `execute`.
   */
  readonly run: <A, E, R>(query: Pending<A, E, R>) => Effect.Effect<A, E | D1Error, R>
  /**
   * Runs statements as one atomic D1 batch: all of them land or none does. A statement that checks a condition
   * (`WHERE EXISTS (...)`) sees the writes of the statements before it in the same batch. Result decoding happens
   * after SQL execution. A decode-stage failure can follow committed writes, so retrying the batch after that
   * failure can repeat those writes. A statement refused by one of our named checks makes the batch write nothing and
   * die with `D1CheckRefused`.
   */
  readonly batch: <const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
    queries: Queries
  ) => Effect.Effect<Answers<Queries>, ErrorOf<Queries[number]> | D1Error, ServicesOf<Queries[number]>>
}

/**
 * D1 through Effect SQL: one statement on its own (`run`), or several as one atomic batch (`batch`), each encoded and
 * decoded by its own Schemas.
 *
 * **Example** (Committing two writes in one batch)
 *
 * ```ts
 * import * as SqlSchema from "effect/sql/SqlSchema"
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import * as SqlClient from "effect/sql/SqlClient"
 * import { D1, NoRows } from "@beep/d1/D1"
 * import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
 *
 * const migrations = new URL("./test/fixtures/note migrations/", import.meta.resolve("@beep/d1/package.json"))
 * const database = D1Test.layer(D1TestOptions.make({ migrations }))
 * const write = Effect.gen(function* () {
 *   const sql = yield* SqlClient.SqlClient
 *   const d1 = yield* D1
 *   const insert = D1.statement({
 *     Request: S.String, Result: NoRows,
 *     execute: (id) => sql`INSERT INTO note (id, body) VALUES (${id}, 'saved')`
 *   })
 *   yield* d1.batch([insert("one"), insert("two")])
 *   return yield* SqlSchema.findAll({ Request: S.Void, Result: S.Struct({ id: S.String }), execute: () => sql`SELECT id FROM note ORDER BY id` })(undefined)
 * })
 * const saved = await Effect.runPromise(write.pipe(Effect.provide(database)))
 * A.map(saved, (row) => row.id) // => ["one", "two"]
 * ```
 *
 * @category services
 */
export class D1 extends Context.Service<D1, D1Shape>()($I.id("D1")) {
  /**
   * A statement with a request Schema and a result Schema. `Request` encodes what the caller passes before `execute`
   * builds the SQL from the encoded value, so a branded id is bound as text and a list of rows as the JSON of its
   * Schema. `Result` decodes the whole list of rows the statement answers (`S.Array(Row)`, or `NoRows`).
   */
  static readonly statement = <Req extends S.Constraint, Res extends S.Constraint>(options: {
    readonly Request: Req
    readonly Result: Res
    readonly execute: (request: Req["Encoded"]) => Statement.Statement<unknown>
  }) =>
    Effect.fnUntraced(function* (
      request: Req["Type"]
    ): Effect.fn.Return<D1Query<Res["Type"]>, D1Error, Req["EncodingServices"] | Res["DecodingServices"]> {
      const encoded = yield* S.encodeEffect(options.Request)(request).pipe(Effect.mapError(D1Error.during("Encode", 0)))
      const services = yield* Effect.context<Res["DecodingServices"]>()
      const decode = S.decodeUnknownEffect(options.Result)
      return {
        statement: options.execute(encoded),
        decode: (rows: ReadonlyArray<unknown>) => decode(rows).pipe(Effect.provideContext(services))
      }
    })

  /** `D1` over an already provided `D1Client`. */
  static readonly layerFromClient: Layer.Layer<D1, never, D1Client.D1Client> = Layer.effect(
    D1,
    Effect.gen(function* () {
      const client = yield* D1Client.D1Client
      const run: D1Shape["run"] = <A, E, R>(query: Pending<A, E, R>): Effect.Effect<A, E | D1Error, R> =>
        Effect.flatMap(query, (built) =>
          built.statement.pipe(
            Effect.catch(D1CheckRefused.orExecution),
            Effect.tap((rows) => Span.note({ "db.response.returned_rows": rows.length })),
            Effect.flatMap((rows) => built.decode(rows).pipe(Effect.mapError(D1Error.during("Decode", 0))))
          )
        ).pipe(Span.outcome(), Effect.withSpan("D1.run"))
      const batch: D1Shape["batch"] = <const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
        queries: Queries
      ) => batchOn({ client, queries })
      return D1.of({ run, batch })
    })
  )

  /** `D1`, `D1Client`, `SqlClient` and `D1Binding` on a Worker's D1 binding. */
  static readonly layer = (options: {
    readonly db: D1Database
  }): Layer.Layer<D1 | D1Client.D1Client | SqlClient.SqlClient | D1Binding> =>
    Layer.mergeAll(D1.layerFromClient, Layer.succeed(D1Binding, options.db)).pipe(
      Layer.provideMerge(D1Client.layer({ db: options.db })),
      Layer.orDie
    )
}
