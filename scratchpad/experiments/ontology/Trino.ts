/**
 * An ontology's lake read by Trino: the engine that queries Iceberg tables wherever they are kept, and the SQL Athena
 * and Starburst speak too. A statement goes to the coordinator as written; its answer is read a page at a time.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import * as Lake from "./Lake.ts"
import type { Secret } from "./PropertyGraph.ts"
import { StoreError } from "./Store.ts"
import { $I } from "./internal/identity.ts"

/**
 * A Trino coordinator, the user statements run as, and where the lake's views are made.
 *
 * @see {@link TrinoServer.Encoded} for fields such as `url` and `user`
 * @category models
 */
export class TrinoServer extends S.Opaque<TrinoServer, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(
      S.annotateKey({ description: "The coordinator's address, such as `https://trino.internal:8443`" })
    ),
    user: S.String.pipe(S.annotateKey({ description: "The user statements run as" })),
    catalog: S.String.pipe(S.annotateKey({ description: "The catalog the lake's views are made in" })),
    schema: S.String.pipe(S.annotateKey({ description: "The schema the lake's views are made in" }))
  }).pipe(
    $I.annotate("TrinoServer", {
      description: "A Trino coordinator, the user statements run as, and where the lake's views are made."
    })
  )
) {}

export declare namespace TrinoServer {
  /**
   * A coordinator as it is encoded.
   *
   * @see {@link TrinoServer} for the schema that checks fields such as `url` and `user`
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly user: string
    readonly catalog: string
    readonly schema: string
  }
}

/**
 * Where a Trino `Lake.Engine` runs its statements, and the user's password where the coordinator asks for one.
 *
 * @category models
 */
export interface TrinoOptions<E, R> {
  readonly server: TrinoServer
  readonly password: O.Option<Secret<E, R>>
}

/** One column of an answer: its name. */
class TrinoColumn extends S.Opaque<TrinoColumn, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String }).pipe($I.annotate("TrinoColumn", { description: "One column of Trino's answer." }))
) {}

/** What Trino refused a statement with. */
class TrinoFailure extends S.Opaque<TrinoFailure, { readonly brand: unique symbol }>()(
  S.Struct({ message: S.String }).pipe(
    $I.annotate("TrinoFailure", { description: "What Trino refused a statement with." })
  )
) {}

/**
 * One page of Trino's answer to a statement: the page that follows it, the columns once they are known, its rows,
 * and what it refused.
 */
class TrinoPage extends S.Opaque<TrinoPage, { readonly brand: unique symbol }>()(
  S.Struct({
    nextUri: S.OptionFromOptionalKey(S.String),
    columns: TrinoColumn.pipe(S.Array, S.OptionFromOptionalKey),
    data: S.Unknown.pipe(S.Array, S.Array, S.withDecodingDefaultKey(Effect.succeed([]))),
    error: S.OptionFromOptionalKey(TrinoFailure)
  }).pipe($I.annotate("TrinoPage", { description: "One page of Trino's answer to a statement." }))
) {}

/**
 * A `Lake.Engine` on a Trino coordinator, over its HTTP protocol: Trino you run, or Starburst.
 *
 * `catalog` and `schema` are where the lake's views are made. The lake's table can be in another catalog: name it
 * with `from` on the store. A coordinator that is starting, or overloaded, answers with no statement at all, which is
 * refused.
 *
 * Trino unrolls a recursive query a fixed number of times, so an ontology with a transitive property is refused when
 * its store is built.
 *
 * **Example:** Read a lake kept in an Iceberg catalog
 * ```typescript
 * export const BankLake = Lake.EngineStore(BankOntology, {
 *   from: `"lake"."bank"."facts"`,
 * }).pipe(
 *   Layer.provide(
 *     OntologyTrino.Engine({
 *       server: OntologyTrino.TrinoServer.make({
 *         url: "https://trino.internal:8443",
 *         user: "bank",
 *         catalog: "views",
 *         schema: "bank",
 *       }),
 *       password: Option.none(),
 *     }),
 *   ),
 * );
 * ```
 *
 * @category layers
 */
export const Engine = <E = never, R = never>(
  options: TrinoOptions<E, R>
): Layer.Layer<Lake.Engine, E, HttpClient.HttpClient | R> =>
  Layer.effect(
    Lake.Engine,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient
      const { server } = options
      const password = yield* options.password.pipe(
        O.map((secret) => (Effect.isEffect(secret) ? secret : Effect.succeed(secret))),
        Effect.transposeOption
      )
      const signed = (request: HttpClientRequest.HttpClientRequest): HttpClientRequest.HttpClientRequest =>
        O.match(password, {
          onNone: () => request,
          onSome: (secret) => HttpClientRequest.basicAuth(request, server.user, secret)
        })
      const query: Lake.EngineShape["query"] = Effect.fn("Trino.query")(function* (
        sql: string
      ): Effect.fn.Return<ReadonlyArray<R.ReadonlyRecord<string, unknown>>, StoreError> {
        const refused = (cause: unknown) => StoreError.make({ message: `Trino refused: ${sql}`, cause })
        const refusedFor = (detail: string) => (cause: unknown) =>
          StoreError.make({ message: `Trino refused (${detail}): ${sql}`, cause })
        const page = (
          request: HttpClientRequest.HttpClientRequest
        ): Effect.Effect<
          readonly [ReadonlyArray<TrinoPage>, O.Option<HttpClientRequest.HttpClientRequest>],
          StoreError
        > =>
          client.execute(signed(request)).pipe(
            Effect.mapError(refused),
            Effect.flatMap((response) =>
              response.status === 200
                ? response.json.pipe(Effect.flatMap(S.decodeUnknownEffect(TrinoPage)), Effect.mapError(refused))
                : response.text.pipe(
                    Effect.mapError(refused),
                    Effect.flatMap((body) => Effect.fail(refusedFor(`status ${response.status}`)(body)))
                  )
            ),
            Effect.flatMap((answer) =>
              O.match(answer.error, {
                onNone: () => Effect.succeed([A.of(answer), O.map(answer.nextUri, HttpClientRequest.get)]),
                onSome: (error) => Effect.fail(refusedFor(error.message)(answer))
              })
            )
          )
        const pages = yield* Stream.paginate(
          HttpClientRequest.post(`${Str.replace(/\/+$/, "")(server.url)}/v1/statement`).pipe(
            HttpClientRequest.setHeaders({
              "X-Trino-User": server.user,
              "X-Trino-Catalog": server.catalog,
              "X-Trino-Schema": server.schema
            }),
            HttpClientRequest.bodyText(sql)
          ),
          page
        ).pipe(Stream.runCollect)
        const columns = pipe(
          A.findFirst(pages, (answer) => answer.columns),
          A.fromOption,
          A.flatten
        )
        return A.flatMap(pages, (answer) =>
          A.map(answer.data, (row) => R.fromIterableWith(columns.entries(), ([i, column]) => [column.name, row[i]]))
        )
      })
      const dialect: Lake.EngineShape["dialect"] = "trino"
      return Lake.Engine.of({ dialect, query })
    })
  )
