/**
 * Every statement the app sends to D1 passes through a Schema both ways. The values it binds are encoded by a
 * request Schema, so a row written to SQL is one the Schema accepts and the JSON handed to `json_each` is that
 * Schema's JSON; the rows it answers are decoded by a result Schema, and a write without RETURNING must answer none
 * (`NoRows`). D1 has no interactive transactions, so writes that must land together are one atomic batch.
 *
 * The rule not to break: a service never runs a `sql` statement on its own. A read goes through `SqlSchema`
 * (`findAll`, `findOneOption`) on the `SqlClient` this layer provides; a write, or any statement of a batch, through
 * `D1.statement`, run with `run` or `batch`.
 *
 * @packageDocumentation
 */
import type { D1Database } from "@cloudflare/workers-types"
import * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as SqlClient from "effect/sql/SqlClient"
import type * as Statement from "effect/sql/Statement"
import { D1Error } from "./D1.errors.ts"
import { $D1Id } from "./internal/identity.ts"

const $I = $D1Id.create("D1")

/**
 * What a write without RETURNING answers: no rows. Decoding a write's answer through it turns "this statement was
 * expected to return nothing" from a comment into a check.
 *
 * @category schemas
 */
export const NoRows = S.Tuple([]).pipe(
  $I.annoteSchema("NoRows", { description: "No rows: what a write without RETURNING answers" })
)

/**
 * The decoded value of `NoRows`: an empty list.
 *
 * @category models
 */
export type NoRows = typeof NoRows.Type

/**
 * `NoRows` on the wire.
 *
 * @category models
 */
export declare namespace NoRows {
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
export class D1Binding extends Context.Service<D1Binding, D1BindingShape>()($I`D1Binding`) {}

const failed = (stage: D1Error["stage"], statement: number) => (cause: unknown) =>
  D1Error.make({ stage, statement, cause })

/** Decodes each statement's rows by that statement's own Result, in order. */
const decodeEach: {
  (
    results: ReadonlyArray<ReadonlyArray<unknown>>
  ): (self: ReadonlyArray<D1Query<unknown>>) => Effect.Effect<ReadonlyArray<unknown>, D1Error>
  (
    self: ReadonlyArray<D1Query<unknown>>,
    results: ReadonlyArray<ReadonlyArray<unknown>>
  ): Effect.Effect<ReadonlyArray<unknown>, D1Error>
} = dual(
  2,
  Effect.fnUntraced(function* (
    self: ReadonlyArray<D1Query<unknown>>,
    results: ReadonlyArray<ReadonlyArray<unknown>>
  ): Effect.fn.Return<ReadonlyArray<unknown>, D1Error> {
    return yield* Effect.forEach(
      A.zip(self, results),
      ([query, rows], index) => query.decode(rows).pipe(Effect.mapError(failed("decode", index))),
      { concurrency: 1 }
    )
  })
)

/**
 * Runs statements as one atomic batch on `client`, then decodes each statement's rows by that statement's own Result,
 * in order. The first signature is the one callers see: one answer per statement, typed by its Result. TypeScript
 * cannot carry the element types of a tuple through a map that runs, so that signature is stated over the second,
 * which is the one checked: answer `i` is always decoded by the Result of statement `i`, and nothing else is returned.
 */
function batchOn<const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
  client: D1Client.D1Client,
  queries: Queries
): Effect.Effect<Answers<Queries>, ErrorOf<Queries[number]> | D1Error, ServicesOf<Queries[number]>>
function batchOn<E, R>(
  client: D1Client.D1Client,
  queries: ReadonlyArray<Pending<unknown, E, R>>
): Effect.Effect<ReadonlyArray<unknown>, E | D1Error, R> {
  return Effect.gen(function* () {
    const built = yield* Effect.forEach(
      queries,
      (query, index) =>
        query.pipe(
          Effect.mapError((error) =>
            S.is(D1Error)(error) ? D1Error.make({ stage: error.stage, statement: index, cause: error.cause }) : error
          )
        ),
      { concurrency: 1 }
    )
    const results = yield* client
      .batch(A.map(built, (query) => query.statement))
      .pipe(Effect.mapError(failed("execute", 0)))
    return yield* decodeEach(built, results)
  }).pipe(Effect.withSpan("D1.batch", { attributes: { "db.batch.size": queries.length } }))
}

/**
 * What `D1` does: run one statement on its own, or several as one atomic batch.
 *
 * @category services
 */
export interface D1Shape {
  /** Runs one statement on its own and decodes its answer. */
  readonly run: <A, E, R>(query: Pending<A, E, R>) => Effect.Effect<A, E | D1Error, R>
  /**
   * Runs statements as one atomic D1 batch: all of them land or none does. A statement that checks a condition
   * (`WHERE EXISTS (...)`) sees the writes of the statements before it in the same batch.
   */
  readonly batch: <const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
    queries: Queries
  ) => Effect.Effect<Answers<Queries>, ErrorOf<Queries[number]> | D1Error, ServicesOf<Queries[number]>>
}

/**
 * D1 through Effect SQL: one statement on its own (`run`), or several as one atomic batch (`batch`), each encoded and
 * decoded by its own Schemas.
 *
 * **Example** (A guarded write and its audit line, together)
 *
 * ```ts
 * import { D1 } from "@beep/d1/D1"
 *
 * const d1 = yield* D1
 * const [removed] = yield* d1.batch([remove({ org, id }), auditLine({ org, id })])
 * ```
 *
 * @category services
 */
export class D1 extends Context.Service<D1, D1Shape>()($I`D1`) {
  /**
   * A statement with a request Schema and a result Schema. `Request` encodes what the caller passes before `execute`
   * builds the SQL from the encoded value, so a branded id is bound as text and a list of rows as the JSON of its
   * Schema. `Result` decodes the whole list of rows the statement answers (`S.Array(Row)`, or `NoRows`).
   */
  static readonly statement =
    <Req extends S.Constraint, Res extends S.Constraint>(options: {
      readonly Request: Req
      readonly Result: Res
      readonly execute: (request: Req["Encoded"]) => Statement.Statement<unknown>
    }) =>
    (request: Req["Type"]): Pending<Res["Type"], D1Error, Req["EncodingServices"] | Res["DecodingServices"]> =>
      Effect.gen(function* () {
        const encoded = yield* S.encodeEffect(options.Request)(request).pipe(Effect.mapError(failed("encode", 0)))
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
            Effect.mapError(failed("execute", 0)),
            Effect.flatMap((rows) => built.decode(rows).pipe(Effect.mapError(failed("decode", 0))))
          )
        ).pipe(Effect.withSpan("D1.run"))
      const batch: D1Shape["batch"] = <const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
        queries: Queries
      ) => batchOn(client, queries)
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
