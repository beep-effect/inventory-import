/**
 * Drizzle on D1, through its Effect integration (`drizzle-orm/effect-d1`) over the `D1Client` a Worker already
 * provides. A read is a select built with Drizzle's core builders and run as an Effect (`Drizzle.query`); a write is
 * built with Drizzle and run as a statement of our own `D1.run` or `D1.batch` (`Drizzle.statement`), beside any
 * hand-written statement, so every atomic write stays one D1 batch (TB-15, docs/standards/tables.md).
 *
 * The rules not to break: effect-d1 has no batch, and its `db.transaction` dies on D1, so a write never runs on the
 * database directly; our code uses no `db.query` (no relations are given) and no `db.transaction`. Building the layer
 * runs no query, so the model Worker's client, opened once per execution, is touched only when a query runs. Bound
 * values never reach an error: `paramsInErrors` stays off.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1"

import { D1Error } from "./D1.errors.ts"
import type { D1Query, Pending } from "./D1.service.ts"
import { $D1Id } from "./internal/identity.ts"

const $I = $D1Id.create("Drizzle")

/**
 * What `Drizzle` holds: effect-d1's database with no relations, and the `D1Client` it runs on, which `make` keeps on
 * it as `$client`.
 *
 * @category services
 */
export interface DrizzleShape extends SQLiteD1Drizzle.EffectSQLiteD1Database {
  readonly $client: D1Client.D1Client
}

/**
 * A query Drizzle built, as far as the bridge reads it: its SQL and the values it binds.
 *
 * @category models
 */
export interface DrizzleBuilt {
  readonly toSQL: () => { readonly sql: string; readonly params: ReadonlyArray<unknown> }
}

/**
 * Drizzle's database on D1, for reads built with its core builders and writes built for `D1.run` and `D1.batch`.
 *
 * **Example** (A write built with Drizzle, in one batch with a hand-written one)
 *
 * ```ts
 * import { D1, NoRows } from "@beep/d1/D1"
 * import { Drizzle } from "@beep/d1/Drizzle"
 *
 * const insert = yield* Drizzle.statement({
 *   Request: Item,
 *   Result: NoRows,
 *   build: ({ request, db }) => db.insert(itemRow).values(request)
 * })
 * yield* (yield* D1).batch([insert(item), auditLine({ org, id })])
 * ```
 *
 * @category services
 */
export class Drizzle extends Context.Service<Drizzle, DrizzleShape>()($I`Drizzle`) {
  /**
   * `Drizzle` over the `D1Client` in context, with drizzle's no-op query logger (the client already opens a span for
   * each statement). It runs no query while it is built.
   */
  static readonly layer: Layer.Layer<Drizzle, never, D1Client.D1Client> = Layer.effect(
    Drizzle,
    SQLiteD1Drizzle.make({ paramsInErrors: false })
  ).pipe(Layer.provide(SQLiteD1Drizzle.EffectLogger.Default))

  /**
   * A write built with Drizzle, as the pending statement `D1.run` and `D1.batch` take. Resolved once, where a store's
   * Layer is built; each call encodes its request with `Request`, builds the query from the encoded value (a builder
   * can throw, as `set({})` does: that is a `D1Error` at `encode`, and nothing is sent), and hands its SQL and values
   * to the `D1Client`. `Result` decodes the rows it answers (`NoRows` for a write without RETURNING).
   */
  static readonly statement = Effect.fnUntraced(function* <
    Req extends S.Constraint,
    Res extends S.Constraint
  >(options: {
    readonly Request: Req
    readonly Result: Res
    readonly build: (input: { readonly request: Req["Encoded"]; readonly db: DrizzleShape }) => DrizzleBuilt
  }): Effect.fn.Return<
    (request: Req["Type"]) => Pending<Res["Type"], D1Error, Req["EncodingServices"] | Res["DecodingServices"]>,
    never,
    Drizzle
  > {
    const db = yield* Drizzle
    const decode = S.decodeUnknownEffect(options.Result)
    return Effect.fnUntraced(function* (
      request: Req["Type"]
    ): Effect.fn.Return<D1Query<Res["Type"]>, D1Error, Req["EncodingServices"] | Res["DecodingServices"]> {
      const encoded = yield* S.encodeEffect(options.Request)(request).pipe(Effect.mapError(D1Error.during("encode", 0)))
      const query = yield* Effect.try({
        try: () => options.build({ request: encoded, db }).toSQL(),
        catch: D1Error.during("encode", 0)
      })
      const services = yield* Effect.context<Res["DecodingServices"]>()
      return {
        statement: db.$client.unsafe(query.sql, query.params),
        decode: (rows: ReadonlyArray<unknown>) => decode(rows).pipe(Effect.provideContext(services))
      }
    })
  })

  /**
   * A read built with Drizzle's core builders and run on effect-d1, as `SqlSchema.findAll` and `findOneOption` take
   * it for `execute`, so its rows decode through the row schema. A builder that throws is a `D1Error` at `encode`; a
   * query that fails is one at `execute`, drizzle's `EffectDrizzleQueryError` kept as its cause.
   */
  static readonly query = Effect.fnUntraced(function* <A>(
    build: (db: DrizzleShape) => Effect.Effect<A, EffectDrizzleQueryError>
  ): Effect.fn.Return<A, D1Error, Drizzle> {
    const db = yield* Drizzle
    const query = yield* Effect.try({ try: () => build(db), catch: D1Error.during("encode", 0) })
    return yield* query.pipe(Effect.mapError(D1Error.atExecution))
  })
}
