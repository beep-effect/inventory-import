/**
 * An ontology on Google Cloud: its lake's rows are streamed into a BigQuery table, BigQuery answers what the lake
 * holds, Cloud Spanner keeps its facts laid out in tables, and its definitions are published to Dataplex Universal
 * Catalog's business glossary. What a reader must not break: the lake's table has one column per field of
 * `Lake.Row`, and every statement a store runs goes through `render` for its dialect.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Dataset } from "@alchemy.run/gcp/BigQuery/Dataset"
import { InsertAll } from "@alchemy.run/gcp/BigQuery/InsertAll"
import { Query } from "@alchemy.run/gcp/BigQuery/Query"
import { decodeRows } from "@alchemy.run/gcp/BigQuery/Rows"
import type { TableField } from "@alchemy.run/gcp/BigQuery/Table"
import { Table } from "@alchemy.run/gcp/BigQuery/Table"
import { Connection } from "@alchemy.run/gcp/BigQueryConnection/Connection"
import { GlossariesTerm } from "@alchemy.run/gcp/Dataplex/GlossariesTerm"
import { Glossary as DataplexGlossary } from "@alchemy.run/gcp/Dataplex/Glossary"
import * as GCPBindings from "@alchemy.run/gcp/GCPBindings"
import { grantFor } from "@alchemy.run/gcp/HttpBinding"
import { Member } from "@alchemy.run/gcp/IAM/Member"
import type { Providers } from "@alchemy.run/gcp/Providers"
import type { Database } from "@alchemy.run/gcp/Spanner/Database"
import { ExecuteDml } from "@alchemy.run/gcp/Spanner/ExecuteDml"
import { ExecuteSql } from "@alchemy.run/gcp/Spanner/ExecuteSql"
import { UpdateDdl } from "@alchemy.run/gcp/Spanner/UpdateDdl"
import { Bucket } from "@alchemy.run/gcp/Storage/Bucket"
import * as Output from "alchemy/Output"
import { RuntimeContext } from "alchemy/RuntimeContext"

import { getSomesStruct } from "@beep/utils/Option"

import { termOf } from "./Expression.ts"
import * as Lake from "./Lake.ts"
import { describe } from "./Manchester.ts"
import type { Executor } from "./Sql.ts"
import { NotCompilable, StoreOptions, make } from "./Sql.ts"
import { compile, render } from "./SqlCompile.ts"
import { StoreError } from "./Store.ts"
import type { Ontology, StoreKey, Terms } from "./Vocabulary.ts"
import { $I } from "./internal/identity.ts"
import { glossaryDescription } from "./internal/text.ts"

/**
 * The columns of a lake's table, as a BigQuery table's schema: one per field of `Lake.Row`.
 *
 * @category constants
 */
export const columns: Array<TableField> = [
  { name: "term", type: "STRING", mode: "REQUIRED" },
  { name: "subject", type: "STRING", mode: "REQUIRED" },
  { name: "op", type: "STRING", mode: "REQUIRED" },
  { name: "text", type: "STRING" },
  { name: "integer", type: "INTEGER" },
  { name: "decimal", type: "FLOAT" },
  { name: "boolean", type: "BOOLEAN" },
  { name: "seq", type: "INTEGER", mode: "REQUIRED" },
  { name: "at", type: "INTEGER", mode: "REQUIRED" }
]

/** The words a refusal adds after "refused": the service's own message in brackets, when it gave one. */
const detail = (message: string): string => (Str.isNonEmpty(message) ? ` (${message})` : "")

/**
 * How an ontology's lake in BigQuery is declared.
 *
 * **Details**
 *
 * A location or a clean-up left out is the resource's own default.
 *
 * @see {@link DataLakeOptions.Encoded} for fields such as `location` and `iceberg`
 * @category models
 */
export class DataLakeOptions extends S.Opaque<DataLakeOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    location: S.String.pipe(
      S.annotateKey({ description: "Where the dataset is kept (`US`, `EU`, `us-central1`, …)" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    iceberg: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Keep the table as Iceberg files in a Cloud Storage bucket, so other engines read the same lake; BigQuery reads and writes it as before"
      }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    forceDestroy: S.Boolean.pipe(
      S.annotateKey({
        description: "Delete the tables and views in the dataset, and the files of an Iceberg lake, when destroyed"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("GcpDataLakeOptions", { description: "How an ontology's lake in BigQuery is declared." }))
) {}

export declare namespace DataLakeOptions {
  /**
   * A lake's options in BigQuery as they are encoded.
   *
   * @see {@link DataLakeOptions} for the schema that checks fields such as `location` and `iceberg`
   * @category models
   */
  export interface Encoded {
    readonly location?: string
    readonly iceberg?: boolean
    readonly forceDestroy?: boolean
  }
}

/**
 * The resources of an ontology's lake in BigQuery. An Iceberg lake also has the bucket its files are kept in and the
 * connection BigQuery writes them through.
 *
 * @category models
 */
export interface DataLake {
  /** The dataset the lake's table is in, and its views are made in. */
  readonly dataset: Dataset
  /** The table the lake's rows are written to. */
  readonly table: Table
  /** The Cloud Storage bucket of an Iceberg lake's files. */
  readonly bucket: O.Option<Bucket>
  /** The connection an Iceberg lake's table is written through. */
  readonly connection: O.Option<Connection>
}

/**
 * An ontology's data lake in BigQuery, declared whole: a dataset named after the ontology, and in it the table the
 * lake's rows are written to. The lake's views are made in the same dataset. An Iceberg lake's table is made once the
 * connection's service account may write the bucket, since BigQuery writes the files as that account.
 *
 * **Example:** The bank's lake
 * ```typescript
 * const lake = yield* OntologyGCP.DataLake(BankOntology, OntologyGCP.DataLakeOptions.make({ location: O.some("US") }));
 *
 * // rows in
 * export const AccountHistoryLive = Lake.toLayer(AccountHistory, BankOntology).pipe(
 *   Layer.provide(OntologyGCP.Writer(lake.table)),
 *   Layer.provide(GCP.BigQuery.InsertAllHttp),
 * );
 *
 * // answers out
 * export const BankLake = Lake.EngineStore(BankOntology).pipe(
 *   Layer.provide(OntologyGCP.BigQuery(lake)),
 *   Layer.provide(GCP.BigQuery.QueryHttp),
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
  Effect.fn("OntologyGCP.DataLake")(function* (
    ontology: Terms,
    options: DataLakeOptions
  ): Effect.fn.Return<DataLake, never, Providers> {
    const { name } = termOf(ontology)
    const placed = getSomesStruct({ location: options.location })
    const cleared = getSomesStruct({ forceDestroy: options.forceDestroy })
    const dataset = yield* Dataset(`${name}Lake`, { ...placed, ...cleared })
    if (!options.iceberg) {
      const table = yield* Table(`${name}Facts`, { datasetId: dataset.datasetId, tableId: "facts", schema: columns })
      return { dataset, table, bucket: O.none(), connection: O.none() }
    }
    const bucket = yield* Bucket(`${name}Files`, { ...placed, ...cleared })
    const connection = yield* Connection(`${name}Connection`, { ...placed, cloudResource: {} })
    const grant = yield* Member(`${name}ConnectionFiles`, {
      kind: "storage.bucket",
      name: bucket.bucketName,
      role: "roles/storage.objectAdmin",
      member: Output.interpolate`serviceAccount:${connection.serviceAccountId}`
    })
    const table = yield* Table(`${name}Facts`, {
      datasetId: dataset.datasetId,
      tableId: "facts",
      schema: columns,
      biglakeConfiguration: {
        connectionId: connection.name,
        storageUri: Output.interpolate`gs://${grant.name}/facts/`
      }
    })
    return { dataset, table, bucket: O.some(bucket), connection: O.some(connection) }
  })
)

/**
 * A `Lake.Writer` that streams the lake's rows into a BigQuery table.
 *
 * A projection delivers a row at least once. Each row is sent with an insert id of its term, subject and place, so
 * BigQuery drops one sent twice in a short while, and the lake's views read one written twice as one.
 *
 * **Example:** The Layer that writes an account's statements
 * ```typescript
 * export const AccountHistoryLive = Lake.toLayer(AccountHistory, BankOntology).pipe(
 *   Layer.provide(OntologyGCP.Writer(lake.table)),
 *   Layer.provide(GCP.BigQuery.InsertAllHttp),
 * );
 * ```
 *
 * @category layers
 */
export const Writer = <E = never, R = never>(
  table: Table | Effect.Effect<Table, E, R>
): Layer.Layer<Lake.Writer, E, InsertAll | R> =>
  Layer.effect(
    Lake.Writer,
    Effect.gen(function* () {
      const insertAll = yield* InsertAll(Effect.isEffect(table) ? yield* table : table)
      const write: Lake.WriterShape["write"] = Effect.fn("Lake.Writer.write")(function* (
        rows: ReadonlyArray<Lake.Row>
      ): Effect.fn.Return<void, Lake.WriteError, RuntimeContext> {
        const response = yield* insertAll({
          rows: A.map(rows, (row) => ({
            insertId: `${row.term}/${row.subject}/${row.seq}`,
            json: {
              term: row.term,
              subject: row.subject,
              op: row.op,
              text: row.text,
              integer: row.integer,
              decimal: row.decimal,
              boolean: row.boolean,
              seq: row.seq,
              at: row.at
            }
          }))
        }).pipe(Effect.mapError((cause) => Lake.WriteError.make({ message: `BigQuery refused the rows.`, cause })))
        yield* O.fromUndefinedOr(response.insertErrors).pipe(
          O.filter((e) => A.isReadonlyArrayNonEmpty(e)),
          O.match({
            onNone: () => Effect.void,
            onSome: (errors) =>
              Effect.fail(
                Lake.WriteError.make({ message: `BigQuery refused ${A.length(errors)} of the rows.`, cause: errors })
              )
          })
        )
      })
      return Lake.Writer.of({ write })
    })
  )

/**
 * A `Lake.Engine` on BigQuery: the lake's views are views of the lake's dataset, and each read of the store is a
 * query job, asked where the store runs. Building it grants the store's host `roles/bigquery.dataEditor` on the
 * dataset, where the views are made and the store's own writes land.
 *
 * BigQuery takes a recursive query only at the top of a statement, so an ontology with a transitive property is
 * refused when its store is built.
 *
 * **Example:** Ask BigQuery what the lake holds
 * ```typescript
 * export const BankLake = Lake.EngineStore(BankOntology).pipe(
 *   Layer.provide(OntologyGCP.BigQuery(lake)),
 *   Layer.provide(GCP.BigQuery.QueryHttp),
 * );
 * ```
 *
 * @category layers
 */
export const BigQuery = (lake: Pick<DataLake, "dataset">): Layer.Layer<Lake.Engine, never, Query> =>
  Layer.effect(
    Lake.Engine,
    Effect.gen(function* () {
      const { dataset } = lake
      const runQuery = yield* Query(dataset)
      const phantom = yield* RuntimeContext.phantom.pipe(Layer.build, Effect.scoped)
      if (globalThis.__ALCHEMY_RUNTIME__ !== true) {
        const bind = yield* GCPBindings.Bind
        yield* bind`Ontology.BigQuery(${dataset})`({
          iam: [grantFor({ role: "roles/bigquery.dataEditor", on: "bigquery.dataset" }, dataset.name)]
        })
      }
      const project = yield* dataset.project
      const datasetId = yield* dataset.datasetId
      const dialect: Lake.EngineShape["dialect"] = "bigquery"
      const schema: Lake.EngineShape["schema"] = Effect.all([project, datasetId], { concurrency: 1 }).pipe(
        Effect.map(([p, d]) => `${p}.${d}`)
      )
      const query: Lake.EngineShape["query"] = Effect.fn(function* (
        sql: string
      ): Effect.fn.Return<ReadonlyArray<R.ReadonlyRecord<string, unknown>>, StoreError, RuntimeContext> {
        const response = yield* runQuery({ query: sql, timeoutMs: 120_000 }).pipe(
          Effect.mapError((cause) =>
            StoreError.make({ message: `BigQuery refused${detail(cause.message)}: ${sql}`, cause })
          )
        )
        if (response.jobComplete !== true) {
          return yield* StoreError.make({ message: `BigQuery did not answer in two minutes: ${sql}` })
        }
        return decodeRows(response.schema, response.rows)
      }, Effect.provideContext(phantom))
      return Lake.Engine.of({ dialect, schema, query })
    })
  )

/** A Spanner statement that changes the schema: Spanner takes it through `UpdateDdl`. */
const SchemaChange = S.String.check(
  S.isPattern(/^\s*(CREATE|DROP|ALTER)\b/i, { expected: "a CREATE, DROP or ALTER statement" })
).pipe($I.annotate("SpannerSchemaChange", { description: "A Spanner statement that changes the schema." }))

/** A Spanner statement that writes rows: Spanner takes it through `ExecuteDml`. */
const RowWrite = S.String.check(
  S.isPattern(/^\s*(INSERT|UPDATE|DELETE)\b/i, { expected: "an INSERT, UPDATE or DELETE statement" })
).pipe($I.annotate("SpannerRowWrite", { description: "A Spanner statement that writes rows." }))

/**
 * What Spanner answers a query with: its columns' names, in the order of each row's cells, and its rows. A column
 * may have an empty name.
 */
class ResultSet extends S.Opaque<ResultSet, { readonly brand: unique symbol }>()(
  S.Struct({
    metadata: S.Struct({
      rowType: S.Struct({
        fields: S.Array(
          S.Struct({
            name: S.String.pipe(
              S.annotateKey({ description: "The column's name, empty when Spanner gives none" }),
              S.withDecodingDefaultKey(Effect.succeed(""))
            )
          })
        ).pipe(
          S.annotateKey({ description: "The result's columns, in the order of each row's cells" }),
          S.withDecodingDefaultKey(Effect.succeed([]))
        )
      }).pipe(
        S.annotateKey({ description: "The type of the result's rows" }),
        S.withDecodingDefaultKey(Effect.succeed({}))
      )
    }).pipe(
      S.annotateKey({ description: "What the result says of itself" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    ),
    rows: S.Unknown.pipe(
      S.Array,
      S.Array,
      S.annotateKey({ description: "The result's rows, each its cells in the columns' order" }),
      S.withDecodingDefaultKey(Effect.succeed([]))
    )
  }).pipe($I.annotate("SpannerResultSet", { description: "What Spanner answers a query with." }))
) {}

/**
 * An ontology's store in Cloud Spanner, laid out as a relational database lays it out: each kind of thing is a
 * table, each single-valued property a column, and each defined class a view, all in one database with Spanner's
 * consistency. Spanner changes its schema, writes and reads by three different calls, and each runs where the store
 * does. The one write of two statements gives the new value first, so it needs no transaction.
 *
 * With `setup`, it makes the tables, indexes and views on first use in one schema change. Spanner has no recursive
 * query, so an ontology with a transitive property fails the Layer with `NotCompilable`.
 *
 * **Example:** Keep the bank's facts in Spanner
 * ```typescript
 * const instance = yield* GCP.Spanner.Instance("Bank", { processingUnits: 100 });
 * const database = yield* GCP.Spanner.Database("BankFacts", { instance: instance.name });
 *
 * export const BankStore = OntologyGCP.SpannerStore(BankOntology, database, Sql.StoreOptions.make({})).pipe(
 *   Layer.provide([
 *     GCP.Spanner.ExecuteSqlHttp,
 *     GCP.Spanner.ExecuteDmlHttp,
 *     GCP.Spanner.UpdateDdlHttp,
 *   ]),
 * );
 * ```
 *
 * @category layers
 */
export const SpannerStore: {
  (
    database: Database,
    options: StoreOptions
  ): <Name extends string>(
    ontology: Ontology<Name, any>
  ) => Layer.Layer<StoreKey<Name>, NotCompilable, ExecuteSql | ExecuteDml | UpdateDdl>
  <Name extends string>(
    ontology: Ontology<Name, any>,
    database: Database,
    options: StoreOptions
  ): Layer.Layer<StoreKey<Name>, NotCompilable, ExecuteSql | ExecuteDml | UpdateDdl>
} = dual(
  3,
  <Name extends string>(
    ontology: Ontology<Name, any>,
    database: Database,
    options: StoreOptions
  ): Layer.Layer<StoreKey<Name>, NotCompilable, ExecuteSql | ExecuteDml | UpdateDdl> =>
    Layer.effect(
      ontology.Store,
      Effect.gen(function* () {
        const executeSql = yield* ExecuteSql(database)
        const executeDml = yield* ExecuteDml(database)
        const updateDdl = yield* UpdateDdl(database)
        const phantom = yield* RuntimeContext.phantom.pipe(Layer.build, Effect.scoped)
        const compiled = compile(ontology, "spanner")
        if (A.isReadonlyArrayNonEmpty(compiled.problems)) {
          return yield* NotCompilable.make({
            message: `The ontology ${termOf(ontology).name} cannot be laid out in tables: ${A.join(compiled.problems, "; ")}.`
          })
        }
        const refused = (sql: string) => (cause: { readonly message: string }) =>
          StoreError.make({ message: `Spanner refused${detail(cause.message)}: ${sql}`, cause })
        const run: Executor["run"] = Effect.fn(function* (
          text: string
        ): Effect.fn.Return<ReadonlyArray<R.ReadonlyRecord<string, unknown>>, StoreError, RuntimeContext> {
          const sql = render(text, "spanner")
          if (S.is(SchemaChange)(sql)) {
            yield* updateDdl([sql]).pipe(Effect.mapError(refused(sql)))
            return []
          }
          if (S.is(RowWrite)(sql)) {
            yield* executeDml([sql]).pipe(Effect.mapError(refused(sql)))
            return []
          }
          const result = yield* executeSql({ sql }).pipe(
            Effect.flatMap(S.decodeUnknownEffect(ResultSet)),
            Effect.mapError(refused(sql))
          )
          const names = A.map(result.metadata.rowType.fields, (field) => field.name)
          return A.map(result.rows, (row) => R.fromEntries(A.zip(names, row)))
        }, Effect.provideContext(phantom))
        return yield* make(compiled, {
          executor: {
            run,
            transaction: identity,
            setup: O.some((texts: ReadonlyArray<string>) => {
              const statements = A.map(texts, (text) => render(text, "spanner"))
              return updateDdl(statements).pipe(
                Effect.mapError(refused(A.join(statements, "; "))),
                Effect.provideContext(phantom)
              )
            })
          },
          setup: options.setup,
          keeping: O.none()
        })
      })
    )
)

/**
 * How an ontology is published to a Dataplex glossary.
 *
 * **Details**
 *
 * A setting left out is the resource's own default.
 *
 * @see {@link GlossaryOptions.Encoded} for the `description` and `location` fields
 * @category models
 */
export class GlossaryOptions extends S.Opaque<GlossaryOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    description: glossaryDescription(),
    location: S.String.pipe(
      S.annotateKey({ description: "The region the glossary is kept in; the stack's GCP region when absent" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("GcpGlossaryOptions", { description: "How an ontology is published to a Dataplex glossary." }))
) {}

export declare namespace GlossaryOptions {
  /**
   * A glossary's options as they are encoded.
   *
   * @see {@link GlossaryOptions} for the schema that checks the `description` and `location` fields
   * @category models
   */
  export interface Encoded {
    readonly description?: string
    readonly location?: string
  }
}

/**
 * The resources of an ontology's Dataplex glossary: the glossary, and its terms by the ontology's term names.
 *
 * @category models
 */
export interface Glossary {
  /** The glossary named after the ontology. */
  readonly glossary: DataplexGlossary
  /** A term of the glossary for each class and property, by its name. */
  readonly terms: R.ReadonlyRecord<string, GlossariesTerm>
}

/**
 * An ontology as a business glossary of Dataplex Universal Catalog: one glossary named after the ontology, and a term
 * for each of its classes and properties. A term's description is the term's own `description`, followed by the
 * definition as `Ontology.describe` writes it, so whoever searches the catalog reads what the code means.
 *
 * Declare it in a stack. A term added to the ontology is a term added on the next deploy, and one taken out is
 * deleted.
 *
 * **Example:** Publish the bank's definitions
 * ```typescript
 * const glossary = yield* OntologyGCP.Glossary(
 *   BankOntology,
 *   OntologyGCP.GlossaryOptions.make({ description: O.some("What the bank's words mean.") }),
 * );
 * ```
 *
 * @category constructors
 */
export const Glossary: {
  (options: GlossaryOptions): (ontology: Terms) => Effect.Effect<Glossary, never, Providers>
  (ontology: Terms, options: GlossaryOptions): Effect.Effect<Glossary, never, Providers>
} = dual(
  2,
  Effect.fn("OntologyGCP.Glossary")(function* (
    ontology: Terms,
    options: GlossaryOptions
  ): Effect.fn.Return<Glossary, never, Providers> {
    const { name, classes, properties } = termOf(ontology)
    const glossary = yield* DataplexGlossary(`${name}Glossary`, {
      displayName: name,
      ...getSomesStruct({ description: options.description, location: options.location })
    })
    const terms = yield* Effect.forEach(
      A.appendAll(R.values(classes), R.values(properties)),
      (term) =>
        GlossariesTerm(`${name}-${term.name}`, {
          glossary: glossary.name,
          displayName: term.name,
          description: term.annotations.description.pipe(A.fromOption, A.append(describe(term)), A.join("\n\n"))
        }).pipe(Effect.map((made): readonly [string, GlossariesTerm] => [term.name, made])),
      { concurrency: 1 }
    )
    return { glossary, terms: R.fromEntries(terms) }
  })
)
