/**
 * An ontology in Snowflake: every statement is a row of one table, and the tables and class views are views Snowflake
 * answers over it. A statement goes to Snowflake's SQL API as written.
 *
 * Not yet run against Snowflake. See `Engine`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import * as Lake from "./Lake.ts"
import type { Secret } from "./PropertyGraph.ts"
import { StoreError } from "./Store.ts"
import { $I } from "./internal/identity.ts"

/**
 * A Snowflake account, its warehouse, and where the table and views are.
 *
 * **Details**
 *
 * Specify a role when statements must run under a role other than the user’s default.
 *
 * @see {@link SnowflakeAccount.Encoded} for fields such as `account` and `warehouse`
 * @category models
 */
export class SnowflakeAccount extends S.Opaque<SnowflakeAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    account: S.String.pipe(
      S.annotateKey({ description: "The account identifier, as in `https://<account>.snowflakecomputing.com`" })
    ),
    warehouse: S.String.pipe(S.annotateKey({ description: "The warehouse that runs the statements" })),
    database: S.String.pipe(S.annotateKey({ description: "The database the table and views are in" })),
    schema: S.String.pipe(S.annotateKey({ description: "The schema the table and views are in" })),
    role: S.String.pipe(
      S.annotateKey({ description: "The role statements run as, when it is not the user's default" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("SnowflakeAccount", {
      description: "A Snowflake account, its warehouse, and where the table and views are."
    })
  )
) {}

export declare namespace SnowflakeAccount {
  /**
   * An account as it is encoded.
   *
   * @see {@link SnowflakeAccount} for the schema that checks fields such as `account` and `warehouse`
   * @category models
   */
  export interface Encoded {
    readonly account: string
    readonly warehouse: string
    readonly database: string
    readonly schema: string
    readonly role?: string
  }
}

/**
 * Where a Snowflake `Lake.Engine` runs its statements, and a programmatic access token of the user they run as.
 *
 * @category models
 */
export interface SnowflakeOptions<E, R> {
  readonly account: SnowflakeAccount
  readonly token: Secret<E, R>
}

/**
 * The session parameters every statement runs with. The compiler quotes a column where it names one and not where it
 * reads one: with `QUOTED_IDENTIFIERS_IGNORE_CASE`, Snowflake takes both as the same name.
 */
const parameters = { QUOTED_IDENTIFIERS_IGNORE_CASE: "true" }

/** How a cell's text is read, by its column's type; a column of any other type keeps its text. */
const readers: R.ReadonlyRecord<string, (text: string) => unknown> = {
  fixed: Number,
  real: Number,
  boolean: (text) => text === "true"
}

/** One column of Snowflake's answer. A name the statement did not quote comes back in capitals, and is read lowered. */
class SnowflakeColumn extends S.Opaque<SnowflakeColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.decode(SchemaTransformation.toLowerCase())),
    type: S.String
  }).pipe($I.annotate("SnowflakeColumn", { description: "One column of Snowflake's answer." }))
) {
  /** One cell, which Snowflake gives as text or null, as a value of the column's type. */
  static readonly read: {
    (cell: O.Option<string>): (self: SnowflakeColumn) => unknown
    (self: SnowflakeColumn, cell: O.Option<string>): unknown
  } = dual(2, (self: SnowflakeColumn, cell: O.Option<string>): unknown =>
    O.match(cell, {
      onNone: () => null,
      onSome: (text) =>
        O.match(R.get(readers, self.type), {
          onNone: () => text,
          onSome: (read) => read(text)
        })
    })
  )
}

/** What Snowflake says of a result: its columns, and the parts a large result comes in. */
class SnowflakeResult extends S.Opaque<SnowflakeResult, { readonly brand: unique symbol }>()(
  S.Struct({
    rowType: S.Array(SnowflakeColumn).pipe(S.withDecodingDefaultKey(Effect.succeed([]))),
    partitionInfo: S.Array(S.Unknown).pipe(S.withDecodingDefaultKey(Effect.succeed([])))
  }).pipe($I.annotate("SnowflakeResult", { description: "What Snowflake says of a result." }))
) {}

/** Snowflake's answer to a statement, or to a request for one of its parts. */
class SnowflakeAnswer extends S.Opaque<SnowflakeAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    message: S.OptionFromOptionalKey(S.String),
    statementHandle: S.OptionFromOptionalKey(S.String),
    resultSetMetaData: SnowflakeResult.pipe(S.withDecodingDefaultKey(Effect.succeed({}))),
    data: S.String.pipe(S.OptionFromNullOr, S.Array, S.Array, S.withDecodingDefaultKey(Effect.succeed([])))
  }).pipe($I.annotate("SnowflakeAnswer", { description: "Snowflake's answer to a statement." }))
) {}

/**
 * A `Lake.Engine` on Snowflake, over its SQL API, signed in with a programmatic access token. A statement that is
 * still running answers 202, and is asked for again; a large result comes in parts, the first in the answer.
 *
 * Snowflake takes a recursive query only at the top of a statement, so an ontology with a transitive property is
 * refused when its store is built.
 *
 * This engine has not yet been run against Snowflake: no account was at hand when it was written. Every other
 * warehouse needed a change its own server showed, so expect one here, and run the store cases against your account
 * before relying on it.
 *
 * **Example:** Keep the bank's facts in Snowflake
 * ```typescript
 * export const BankStore = Lake.EngineStore(BankOntology).pipe(
 *   Layer.provide(
 *     OntologySnowflake.Engine({
 *       account: OntologySnowflake.SnowflakeAccount.make({
 *         account: "acme-prod",
 *         warehouse: "COMPUTE_WH",
 *         database: "BANK",
 *         schema: "PUBLIC",
 *       }),
 *       token: Config.Redacted("SNOWFLAKE_TOKEN"),
 *     }),
 *   ),
 * );
 * ```
 *
 * @category layers
 */
export const Engine = <E = never, R = never>(
  options: SnowflakeOptions<E, R>
): Layer.Layer<Lake.Engine, E, HttpClient.HttpClient | R> =>
  Layer.effect(
    Lake.Engine,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient
      const { account } = options
      const token = yield* Effect.isEffect(options.token) ? options.token : Effect.succeed(options.token)
      const base = `https://${account.account}.snowflakecomputing.com/api/v2/statements`
      const signed = (request: HttpClientRequest.HttpClientRequest): HttpClientRequest.HttpClientRequest =>
        request.pipe(
          HttpClientRequest.bearerToken(token),
          HttpClientRequest.setHeaders({
            "X-Snowflake-Authorization-Token-Type": "PROGRAMMATIC_ACCESS_TOKEN",
            Accept: "application/json"
          })
        )
      const query: Lake.EngineShape["query"] = Effect.fn("Snowflake.query")(function* (
        sql: string
      ): Effect.fn.Return<ReadonlyArray<R.ReadonlyRecord<string, unknown>>, StoreError> {
        const refused = (cause: unknown) => StoreError.make({ message: `Snowflake refused: ${sql}`, cause })
        const refusedFor = (detail: string) => (cause: unknown) =>
          StoreError.make({ message: `Snowflake refused (${detail}): ${sql}`, cause })
        const answerOf = (request: HttpClientRequest.HttpClientRequest) =>
          client.execute(signed(request)).pipe(
            Effect.mapError(refused),
            Effect.flatMap((response) =>
              response.json.pipe(
                Effect.flatMap(S.decodeUnknownEffect(SnowflakeAnswer)),
                Effect.mapBoth({
                  onFailure: refusedFor(`status ${response.status}`),
                  onSuccess: (body) => ({ status: response.status, body })
                })
              )
            )
          )
        const first = yield* answerOf(
          HttpClientRequest.post(base).pipe(
            HttpClientRequest.bodyJsonUnsafe({
              statement: sql,
              timeout: 120,
              warehouse: account.warehouse,
              database: account.database,
              schema: account.schema,
              ...R.getSomes({ role: account.role }),
              parameters
            })
          )
        )
        const answer = yield* first.body.statementHandle.pipe(
          O.filter(() => first.status === 202),
          O.match({
            onNone: () => Effect.succeed(first),
            onSome: (handle) =>
              answerOf(HttpClientRequest.get(`${base}/${handle}`)).pipe(
                Effect.repeat({
                  schedule: Schedule.spaced("500 millis"),
                  until: (polled) => polled.status !== 202,
                  times: 240
                })
              )
          })
        )
        if (answer.status !== 200) {
          return yield* O.match(answer.body.message, {
            onNone: () => refusedFor(`status ${answer.status}`)(answer.body),
            onSome: (message) => refusedFor(message)(answer.body)
          })
        }
        const parts = yield* O.match(answer.body.statementHandle, {
          onNone: () => Effect.succeed(A.empty<ReadonlyArray<ReadonlyArray<O.Option<string>>>>()),
          onSome: (handle) =>
            Effect.forEach(
              A.drop(answer.body.resultSetMetaData.partitionInfo, 1),
              (_, i) =>
                answerOf(
                  HttpClientRequest.get(`${base}/${handle}`).pipe(
                    HttpClientRequest.setUrlParams({ partition: `${i + 1}` })
                  )
                ).pipe(Effect.map((next) => next.body.data)),
              { concurrency: 1 }
            )
        })
        const columns = answer.body.resultSetMetaData.rowType
        return A.map(A.appendAll(answer.body.data, A.flatten(parts)), (row) =>
          R.fromEntries(A.zipWith(columns, row, (column, cell) => [column.name, SnowflakeColumn.read(column, cell)]))
        )
      })
      const dialect: Lake.EngineShape["dialect"] = "snowflake"
      return Lake.Engine.of({ dialect, query })
    })
  )
