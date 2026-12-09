/**
 * An ontology's lake on Cloudflare: its rows go through a Pipelines stream into an Iceberg table of an R2 Data
 * Catalog. What a reader must not break: the stream's schema is `Lake.Row`, and the table is `facts` in a namespace
 * named after the ontology, so every engine that reads the catalog finds the lake where `Lake.ddl` looks for it.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { Pipeline } from "@alchemy.run/cloudflare/Pipelines/Pipeline"
import { Sink } from "@alchemy.run/cloudflare/Pipelines/Sink"
import { Stream } from "@alchemy.run/cloudflare/Pipelines/Stream"
import { WriteStream } from "@alchemy.run/cloudflare/Pipelines/WriteStream"
import type { Providers } from "@alchemy.run/cloudflare/Providers"
import { Bucket } from "@alchemy.run/cloudflare/R2/Bucket"
import { DataCatalog } from "@alchemy.run/cloudflare/R2/DataCatalog"
import * as Output from "alchemy/Output"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { getSomesStruct } from "@beep/utils/Option"

import { termOf } from "./Expression.ts"
import * as Lake from "./Lake.ts"
import type { Terms } from "./Vocabulary.ts"
import { OntologyDefect } from "./internal/defect.ts"
import { $I } from "./internal/identity.ts"
import { CatalogName } from "./internal/text.ts"

/**
 * How an ontology's lake on Cloudflare is declared. A setting left out is the resource's own default.
 *
 * @category models
 */
export class DataLakeOptions extends S.Opaque<DataLakeOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    token: S.Redacted(S.String).pipe(
      S.annotateKey({
        description: "A Cloudflare API token that may write the R2 Data Catalog: the sink commits with it"
      })
    ),
    interval: S.Duration.pipe(
      S.annotateKey({ description: "How often the sink commits the rows it holds; the sink's own when absent" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    http: S.Boolean.pipe(
      S.annotateKey({ description: "Give the stream an HTTP endpoint, for a writer that is not a Worker" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    forceDestroy: S.Boolean.pipe(
      S.annotateKey({ description: "Delete the Bucket's objects when it is destroyed" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("CloudflareDataLakeOptions", { description: "How an ontology's lake on Cloudflare is declared." })
  )
) {}

export declare namespace DataLakeOptions {
  /**
   * A lake's options on Cloudflare as they are encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly token: Redacted.Redacted<string>
    readonly interval?: Duration.Duration
    readonly http?: boolean
    readonly forceDestroy?: boolean
  }
}

/**
 * The resources of an ontology's lake on Cloudflare.
 *
 * @category models
 */
export interface DataLake {
  /** The R2 Bucket the catalog keeps its files in. */
  readonly bucket: Bucket
  /** The R2 Data Catalog over the Bucket. */
  readonly catalog: DataCatalog
  /** The stream the lake's rows are sent to. */
  readonly stream: Stream<Lake.Row>
  /** The sink that commits the rows to the table `facts`. */
  readonly sink: Sink
  /** The pipeline from the stream into the sink. */
  readonly pipeline: Pipeline
  /** The catalog namespace the table is in. */
  readonly namespace: string
}

/**
 * An ontology's data lake on Cloudflare, declared whole: an R2 Bucket with a Data Catalog, the stream the lake's rows
 * are sent to, and the pipeline that commits them to the Iceberg table `facts`, in a namespace named after the
 * ontology in lowercase.
 *
 * The table is Iceberg, read through the catalog's REST endpoint by any engine that speaks it. Make the lake's views
 * there with `Lake.ddl`.
 *
 * **Example:** The bank's lake
 * ```typescript
 * const lake = yield* OntologyCloudflare.DataLake(BankOntology, OntologyCloudflare.DataLakeOptions.make({ token }));
 *
 * export const AccountHistoryLive = Lake.toLayer(AccountHistory, BankOntology).pipe(
 *   Layer.provide(OntologyCloudflare.Writer(lake.stream)),
 *   Layer.provide(Cloudflare.Basin.WriteStreamBinding),
 * );
 * ```
 *
 * @category constructors
 */
export const DataLake: {
  (options: DataLakeOptions): (ontology: Terms) => Effect.Effect<DataLake, never, Providers>
  (ontology: Terms, options: DataLakeOptions): Effect.Effect<DataLake, never, Providers>
} = dual(
  2,
  Effect.fn("OntologyCloudflare.DataLake")(function* (
    ontology: Terms,
    options: DataLakeOptions
  ): Effect.fn.Return<DataLake, never, Providers> {
    const { name } = termOf(ontology)
    const namespace = yield* S.decodeEffect(CatalogName)(name).pipe(
      Effect.catchTag("SchemaError", (cause) =>
        Effect.die(OntologyDefect.make({ message: `No namespace was made of ${name}.`, cause: O.some(cause) }))
      )
    )
    const bucket = yield* Bucket(`${name}Lake`, getSomesStruct({ forceDestroy: options.forceDestroy }))
    const catalog = yield* DataCatalog(`${name}Catalog`, { bucket })
    const stream = yield* Stream(`${name}Statements`, {
      schema: Lake.Row,
      ...getSomesStruct({ http: options.http })
    })
    const sink = yield* Sink(`${name}Facts`, {
      type: "basin_catalog",
      catalog,
      table: { namespace, name: "facts" },
      ...getSomesStruct({
        rollingPolicy: O.map(options.interval, (interval) => ({ intervalSeconds: Duration.toSeconds(interval) }))
      }),
      token: options.token
    })
    const pipeline = yield* Pipeline(`${name}Pipeline`, {
      sql: Output.interpolate`INSERT INTO ${sink.name} SELECT * FROM ${stream.name}`
    })
    return { bucket, catalog, stream, sink, pipeline, namespace }
  })
)

/**
 * A `Lake.Writer` that sends the lake's rows to a Pipelines stream. Declare the stream with `Lake.Row` as its schema,
 * and a pipeline from it into a sink on an R2 Data Catalog table: the table is the lake.
 *
 * A stream delivers a row at least once, and the lake's views read a row written twice as one.
 *
 * **Example:** A stream of statements, and the Layer that writes to it
 * ```typescript
 * export const Statements = Cloudflare.Basin.Stream("Statements", { schema: Lake.Row });
 *
 * export const AccountHistoryLive = Lake.toLayer(AccountHistory, BankOntology).pipe(
 *   Layer.provide(OntologyCloudflare.Writer(Statements)),
 *   Layer.provide(Cloudflare.Basin.WriteStreamBinding),
 * );
 * ```
 *
 * **Example:** The table the stream fills
 * ```typescript
 * const bucket = yield* Cloudflare.R2.Bucket("Lake");
 * const catalog = yield* Cloudflare.Basin.Catalog("Catalog", { bucket });
 * const statements = yield* Statements;
 * const table = yield* Cloudflare.Basin.Sink("Facts", {
 *   type: "basin_catalog",
 *   catalog,
 *   table: { namespace: "bank", name: "facts" },
 *   token,
 * });
 * yield* Cloudflare.Basin.Pipeline("FactsPipeline", {
 *   sql: Output.interpolate`INSERT INTO ${table.name} SELECT * FROM ${statements.name}`,
 * });
 * ```
 *
 * @category layers
 */
export const Writer = <E = never, R = never>(
  stream: Stream<Lake.Row> | Effect.Effect<Stream<Lake.Row>, E, R>
): Layer.Layer<Lake.Writer, E, WriteStream | R> =>
  Layer.effect(
    Lake.Writer,
    Effect.gen(function* () {
      const statements = yield* WriteStream(stream)
      const write: Lake.WriterShape["write"] = Effect.fn("Lake.Writer.write")(function* (
        rows: ReadonlyArray<Lake.Row>
      ): Effect.fn.Return<void, Lake.WriteError, RuntimeContext> {
        yield* statements
          .send(rows)
          .pipe(Effect.mapError((cause) => Lake.WriteError.make({ message: cause.message, cause })))
      })
      return Lake.Writer.of({ write })
    })
  )
