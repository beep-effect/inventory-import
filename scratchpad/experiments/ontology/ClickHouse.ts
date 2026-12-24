/**
 * An ontology in ClickHouse: every statement is a row of one table, and the tables and class views are views
 * ClickHouse answers over it. A statement goes to the server as written, with the settings that make ClickHouse read
 * it as the other dialects do.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import * as Lake from "./Lake.ts"
import type { Secret } from "./PropertyGraph.ts"
import { StoreError } from "./Store.ts"
import { $I } from "./internal/identity.ts"

/**
 * A ClickHouse server, the user statements run as, and the database the table and views are in.
 *
 * @see {@link ClickHouseServer.Encoded} for fields such as `url` and `user`
 * @category models
 */
export class ClickHouseServer extends S.Opaque<ClickHouseServer, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "The server's HTTP endpoint, such as `https://host:8443`" })),
    user: S.String.pipe(
      S.annotateKey({ description: "The user to run statements as" }),
      S.withConstructorDefault(Effect.succeed("default"))
    ),
    database: S.String.pipe(
      S.annotateKey({ description: "The database the table and views are in" }),
      S.withConstructorDefault(Effect.succeed("default"))
    )
  }).pipe(
    $I.annotate("ClickHouseServer", {
      description: "A ClickHouse server, the user statements run as, and the database the table and views are in."
    })
  )
) {}

export declare namespace ClickHouseServer {
  /**
   * A server as it is encoded.
   *
   * @see {@link ClickHouseServer} for the schema that checks fields such as `url` and `user`
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly user: string
    readonly database: string
  }
}

/**
 * Where a ClickHouse `Lake.Engine` runs its statements, and the user's password.
 *
 * @category models
 */
export interface ClickHouseOptions<E, R> {
  readonly server: ClickHouseServer
  readonly password: Secret<E, R>
}

/**
 * The settings every statement runs with, so ClickHouse reads it as the other dialects do: a 64-bit integer is a
 * number, an outer join's missing side is null (not a zero or an empty text), `UNION` drops what is said twice, and
 * in `value AS subject, subject AS value` a name is the column's before it is another's alias.
 */
const settings = {
  default_format: "JSON",
  output_format_json_quote_64bit_integers: "0",
  join_use_nulls: "1",
  union_default_mode: "DISTINCT",
  prefer_column_name_to_alias: "1"
}

/** ClickHouse's answer to a statement that returns rows: the rows, each by column name. */
class ClickHouseAnswer extends S.Opaque<ClickHouseAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Array(S.Record(S.String, S.Unknown)).pipe(S.withDecodingDefaultKey(Effect.succeed([])))
  }).pipe($I.annotate("ClickHouseAnswer", { description: "ClickHouse's answer to a statement that returns rows." }))
) {
  /** The answer as the JSON text ClickHouse sends. */
  static readonly FromJson = S.fromJsonString(ClickHouseAnswer)
}

/**
 * A `Lake.Engine` on a ClickHouse server, over its HTTP interface: ClickHouse Cloud, or one you run yourself. A
 * statement that returns no rows answers with no body.
 *
 * ClickHouse takes a recursive query only at the top of a statement, so an ontology with a transitive property is
 * refused when its store is built. The views read their outer row from inside a subquery, which ClickHouse plans from
 * 26.11: 25.8 and 26.1 refuse them.
 *
 * **Example:** Keep the bank's facts in ClickHouse
 * ```typescript
 * export const BankStore = Lake.EngineStore(BankOntology).pipe(
 *   Layer.provide(
 *     OntologyClickHouse.Engine({
 *       server: OntologyClickHouse.ClickHouseServer.make({
 *         url: "https://abc123.us-east-1.aws.clickhouse.cloud:8443",
 *       }),
 *       password: Config.Redacted("CLICKHOUSE_PASSWORD"),
 *     }),
 *   ),
 * );
 * ```
 *
 * @category layers
 */
export const Engine = <E = never, R = never>(
  options: ClickHouseOptions<E, R>
): Layer.Layer<Lake.Engine, E, HttpClient.HttpClient | R> =>
  Layer.effect(
    Lake.Engine,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient
      const { server } = options
      const password = yield* Effect.isEffect(options.password) ? options.password : Effect.succeed(options.password)
      const query: Lake.EngineShape["query"] = Effect.fn("ClickHouse.query")(function* (
        sql: string
      ): Effect.fn.Return<ReadonlyArray<R.ReadonlyRecord<string, unknown>>, StoreError> {
        const refused = (cause: unknown) => StoreError.make({ message: `ClickHouse refused: ${sql}`, cause })
        const response = yield* client
          .execute(
            HttpClientRequest.post(server.url).pipe(
              HttpClientRequest.setUrlParams({ database: server.database, ...settings }),
              HttpClientRequest.setHeaders({
                "X-ClickHouse-User": server.user,
                "X-ClickHouse-Key": Redacted.isRedacted(password) ? Redacted.value(password) : password
              }),
              HttpClientRequest.bodyText(sql)
            )
          )
          .pipe(Effect.mapError(refused))
        const body = yield* response.text.pipe(Effect.flatMap(S.decodeEffect(S.Trim)), Effect.mapError(refused))
        if (response.status !== 200) {
          return yield* StoreError.make({ message: `ClickHouse refused (${body}): ${sql}`, cause: body })
        }
        return yield* Str.isEmpty(body)
          ? Effect.succeed([])
          : S.decodeEffect(ClickHouseAnswer.FromJson)(body).pipe(
              Effect.mapBoth({
                onFailure: (cause) =>
                  StoreError.make({ message: `ClickHouse refused with what is not JSON: ${sql}`, cause }),
                onSuccess: (answer) => answer.data
              })
            )
      })
      const dialect: Lake.EngineShape["dialect"] = "clickhouse"
      return Lake.Engine.of({ dialect, query })
    })
  )
